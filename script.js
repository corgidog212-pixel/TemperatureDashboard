const API_BASE =
    "https://cwtvk1yah9.execute-api.us-east-2.amazonaws.com";

const READINGS_API = `${API_BASE}/readings`;
const DEVICES_API = `${API_BASE}/devices`;
const SETTINGS_API = `${API_BASE}/settings`;
const SUBSCRIBE_API = `${API_BASE}/subscribe`;
const SUBSCRIBERS_API = `${API_BASE}/subscribers`;
const UNSUBSCRIBE_API = `${API_BASE}/unsubscribe`;

let devices = [];
let selectedDeviceId = "";

let tempChart = null;
let humidityChart = null;


/* --------------------------------------------------
   Conversion and reading helpers
-------------------------------------------------- */

function fahrenheitToCelsius(fahrenheit) {
    const value = Number(fahrenheit);

    if (!Number.isFinite(value)) {
        return NaN;
    }

    return (value - 32) * 5 / 9;
}


function celsiusToFahrenheit(celsius) {
    const value = Number(celsius);

    if (!Number.isFinite(value)) {
        return NaN;
    }

    return (value * 9 / 5) + 32;
}


function getTemperatureC(reading) {
    const temperatureC = Number(reading.temperatureC);

    if (Number.isFinite(temperatureC)) {
        return temperatureC;
    }

    return fahrenheitToCelsius(reading.temperatureF);
}


function getSignalStrength(reading) {
    const loRaRssi = Number(reading.rssi);

    if (Number.isFinite(loRaRssi)) {
        return loRaRssi;
    }

    return Number(reading.signalStrength);
}


function getUptimeSeconds(reading) {
    const loRaUptime = Number(reading.uptimeSeconds);

    if (Number.isFinite(loRaUptime)) {
        return loRaUptime;
    }

    return Number(reading.uptime);
}


function isLoRaReading(reading) {
    return (
        reading.nodeId !== undefined ||
        reading.rssi !== undefined ||
        reading.snr !== undefined ||
        reading.sensorMac !== undefined ||
        reading.gatewayMac !== undefined
    );
}


function parseReadingTime(timestamp) {
    const raw = String(timestamp ?? "").trim();

    if (!raw) {
        return new Date(NaN);
    }

    /*
     * LoRa timestamps are currently stored as millisecond
     * numbers, while Boron timestamps may be ISO strings.
     */
    if (/^\d+$/.test(raw)) {
        return new Date(Number(raw));
    }

    return new Date(raw);
}


/* --------------------------------------------------
   General display helpers
-------------------------------------------------- */

function setText(elementId, value) {
    const element = document.getElementById(elementId);

    if (element) {
        element.textContent = value;
    }
}


function addActivity(message) {
    const log = document.getElementById("activityLog");

    if (!log) {
        return;
    }

    const item = document.createElement("div");

    item.className = "activity-item";
    item.textContent =
        `${new Date().toLocaleTimeString()} — ${message}`;

    log.prepend(item);
}


function formatUptime(rawSeconds) {
    const seconds = Number(rawSeconds);

    if (!Number.isFinite(seconds)) {
        return "--";
    }

    const days = Math.floor(seconds / 86400);

    const hours = Math.floor(
        (seconds % 86400) / 3600
    );

    const minutes = Math.floor(
        (seconds % 3600) / 60
    );

    if (days > 0) {
        return `${days}d ${hours}h ${minutes}m`;
    }

    if (hours > 0) {
        return `${hours}h ${minutes}m`;
    }

    return `${minutes}m`;
}


/* --------------------------------------------------
   Device list
-------------------------------------------------- */

async function loadDevices() {
    const selector =
        document.getElementById("deviceSelector");

    try {
        const response = await fetch(DEVICES_API);

        if (!response.ok) {
            throw new Error(
                `Devices request failed: ${response.status}`
            );
        }

        const result = await response.json();

        if (!Array.isArray(result) || result.length === 0) {
            throw new Error(
                "No enabled devices were returned"
            );
        }

        devices = result;
        selector.innerHTML = "";

        for (const device of devices) {
            const option =
                document.createElement("option");

            option.value = device.deviceId;

            option.textContent =
                device.location
                    ? `${device.deviceName} — ${device.location}`
                    : device.deviceName || device.deviceId;

            selector.appendChild(option);
        }

        selectedDeviceId = devices[0].deviceId;
        selector.value = selectedDeviceId;

        updateSelectedDeviceInformation();

        await Promise.all([
            loadData(),
            loadDeviceSettings(),
            loadSubscribers()
        ]);

    } catch (error) {
        console.error(
            "Could not load devices:",
            error
        );

        if (selector) {
            selector.innerHTML =
                '<option value="">Could not load devices</option>';
        }

        setText(
            "selectedDeviceName",
            "Device list unavailable"
        );

        setText(
            "selectedDeviceLocation",
            "--"
        );

        setText(
            "status",
            "⚠️ Error"
        );

        setText(
            "subscriberList",
            "Could not load the device list."
        );

        addActivity(
            "Failed to load device list"
        );
    }
}


function updateSelectedDeviceInformation() {
    const selectedDevice = devices.find(
        device =>
            device.deviceId === selectedDeviceId
    );

    if (!selectedDevice) {
        return;
    }

    const name =
        selectedDevice.deviceName ||
        selectedDevice.deviceId;

    const location =
        selectedDevice.location?.trim() ||
        selectedDevice['"location"']?.trim() ||
        "Location not set";

    setText(
        "selectedDeviceName",
        name
    );

    setText(
        "selectedDeviceLocation",
        location
    );

    setText(
        "deviceName",
        name
    );

    setText(
        "deviceLocation",
        location
    );

    setText(
        "deviceId",
        selectedDevice.deviceId
    );
}


async function changeSelectedDevice() {
    const selector =
        document.getElementById("deviceSelector");

    selectedDeviceId = selector.value;

    updateSelectedDeviceInformation();
    clearDisplayedReadings();

    setText("saveStatus", "");
    setText("emailStatus", "");

    const selectedName =
        document
            .getElementById("selectedDeviceName")
            ?.textContent ||
        selectedDeviceId;

    addActivity(
        `Selected ${selectedName}`
    );

    await Promise.all([
        loadData(),
        loadDeviceSettings(),
        loadSubscribers()
    ]);
}


/* --------------------------------------------------
   Clear readings while switching devices
-------------------------------------------------- */

function clearDisplayedReadings() {
    setText("temperature", "-- °C");
    setText("humidity", "-- %");
    setText("status", "Loading...");
    setText("currentLimit", "-- °C");

    setText("batteryVoltage", "-- V");
    setText("signalStrength", "-- dBm");

    /*
     * These are changed again after the first reading
     * identifies the selected device type.
     */
    setText("signalLabel", "Signal");
    setText("connectionType", "--");

    setText("powerSource", "--");
    setText("firmwareVersion", "--");
    setText("batteryInfo", "--");
    setText("batteryPercent", "--");
    setText("signalInfo", "--");
    setText("uptime", "--");
    setText("lastUpdate", "--");
    setText("timeSince", "--");

    setText(
        "subscriberList",
        "Loading subscribers..."
    );

    setText(
        "subscriberCounts",
        ""
    );

    const alertLimit =
        document.getElementById("alertLimit");

    const offlineMinutes =
        document.getElementById("offlineMinutes");

    const lowBatteryPercent =
        document.getElementById("lowBatteryPercent");

    if (alertLimit) {
        alertLimit.value = "";
    }

    if (offlineMinutes) {
        offlineMinutes.value = "";
    }

    if (lowBatteryPercent) {
        lowBatteryPercent.value = "";
    }

    if (tempChart) {
        tempChart.destroy();
        tempChart = null;
    }

    if (humidityChart) {
        humidityChart.destroy();
        humidityChart = null;
    }
}


/* --------------------------------------------------
   Readings
-------------------------------------------------- */

async function loadData() {
    if (!selectedDeviceId) {
        return;
    }

    try {
        const url =
            `${READINGS_API}?deviceId=` +
            encodeURIComponent(selectedDeviceId);

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(
                `Readings request failed: ${response.status}`
            );
        }

        const data = await response.json();

        if (!Array.isArray(data) || data.length === 0) {
            setText("status", "⚠️ No Data");
            setText("signalLabel", "Signal");
            setText("connectionType", "--");

            addActivity(
                "No readings found for selected device"
            );

            return;
        }

        const latest = data[0];

        const loRaDevice =
            isLoRaReading(latest);

        /*
         * Dynamically change the dashboard wording.
         *
         * Boron:
         * LTE Signal
         * LTE Cellular
         *
         * LoRa:
         * LoRa RSSI
         * LoRa via Gateway
         */
        setText(
            "signalLabel",
            loRaDevice
                ? "LoRa RSSI"
                : "LTE Signal"
        );

        setText(
            "connectionType",
            loRaDevice
                ? "LoRa via Gateway"
                : "LTE Cellular"
        );

        const temperatureC =
            getTemperatureC(latest);

        const humidity =
            Number(latest.humidity);

        setText(
            "temperature",
            Number.isFinite(temperatureC)
                ? `${temperatureC.toFixed(1)} °C`
                : "-- °C"
        );

        setText(
            "humidity",
            Number.isFinite(humidity)
                ? `${humidity.toFixed(1)} %`
                : "-- %"
        );

        setText(
            "firmwareVersion",
            latest.firmwareVersion ||
            (
                loRaDevice
                    ? `Packet v${latest.packetVersion ?? "--"}`
                    : "--"
            )
        );

        const batteryVoltage =
            Number(latest.batteryVoltage);

        if (Number.isFinite(batteryVoltage)) {
            const formattedVoltage =
                `${batteryVoltage.toFixed(2)} V`;

            setText(
                "batteryInfo",
                formattedVoltage
            );

            setText(
                "batteryVoltage",
                formattedVoltage
            );
        } else {
            setText(
                "batteryInfo",
                "--"
            );

            setText(
                "batteryVoltage",
                "-- V"
            );
        }

        const chargePercent =
            Number(latest.batteryPercent);

        setText(
            "batteryPercent",
            Number.isFinite(chargePercent)
                ? `${chargePercent.toFixed(1)} %`
                : "--"
        );

        const signalStrength =
            getSignalStrength(latest);

        if (Number.isFinite(signalStrength)) {
            const formattedSignal =
                `${signalStrength.toFixed(1)} dBm`;

            setText(
                "signalInfo",
                formattedSignal
            );

            setText(
                "signalStrength",
                formattedSignal
            );
        } else {
            setText(
                "signalInfo",
                "--"
            );

            setText(
                "signalStrength",
                "-- dBm"
            );
        }

        setText(
            "powerSource",
            loRaDevice
                ? (
                    `LoRa${
                        latest.snr !== undefined
                            ? ` / SNR ${latest.snr} dB`
                            : ""
                    }`
                )
                : (
                    latest.powerSource ||
                    "--"
                )
        );

        setText(
            "uptime",
            formatUptime(
                getUptimeSeconds(latest)
            )
        );

        const lastReadingTime =
            parseReadingTime(latest.timestamp);

        if (
            Number.isNaN(
                lastReadingTime.getTime()
            )
        ) {
            throw new Error(
                "Invalid reading timestamp"
            );
        }

        const minutesSinceLastReading =
            (
                new Date() -
                lastReadingTime
            ) /
            1000 /
            60;

        setText(
            "lastUpdate",
            lastReadingTime.toLocaleString()
        );

        setText(
            "timeSince",
            `${minutesSinceLastReading.toFixed(1)} min ago`
        );

        const selectedDevice =
            devices.find(
                device =>
                    device.deviceId ===
                    selectedDeviceId
            );

        const offlineLimit =
            Number(
                selectedDevice?.offlineMinutes
            ) || 10;

        const statusElement =
            document.getElementById("status");

        if (statusElement) {
            if (
                minutesSinceLastReading >
                offlineLimit
            ) {
                statusElement.textContent =
                    "🔴 Offline";

                statusElement.className =
                    "metric offline";
            } else {
                statusElement.textContent =
                    "🟢 Online";

                statusElement.className =
                    "metric online";
            }
        }

        updateCharts(data);

    } catch (error) {
        console.error(
            "Could not load readings:",
            error
        );

        setText(
            "status",
            "⚠️ Error"
        );

        addActivity(
            "Failed to load sensor readings"
        );
    }
}


/* --------------------------------------------------
   Charts
-------------------------------------------------- */

function updateCharts(data) {
    const chartData = data
        .slice()
        .reverse()
        .map(item => ({
            timestamp:
                parseReadingTime(item.timestamp),

            temperatureC:
                getTemperatureC(item),

            humidity:
                Number(item.humidity)
        }))
        .filter(item => (
            !Number.isNaN(
                item.timestamp.getTime()
            ) &&
            Number.isFinite(
                item.temperatureC
            )
        ));

    const labels =
        chartData.map(item =>
            item.timestamp.toLocaleTimeString()
        );

    const temperatures =
        chartData.map(item =>
            item.temperatureC
        );

    const humidities =
        chartData.map(item =>
            Number.isFinite(item.humidity)
                ? item.humidity
                : null
        );

    if (tempChart) {
        tempChart.destroy();
    }

    if (humidityChart) {
        humidityChart.destroy();
    }

    const tempCanvas =
        document.getElementById("tempChart");

    const humidityCanvas =
        document.getElementById("humidityChart");

    if (tempCanvas) {
        tempChart = new Chart(
            tempCanvas,
            {
                type: "line",

                data: {
                    labels,

                    datasets: [
                        {
                            label:
                                "Temperature (°C)",

                            data:
                                temperatures,

                            tension:
                                0.35
                        }
                    ]
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false,

                    scales: {
                        y: {
                            min: -80,
                            max: 60,

                            title: {
                                display: true,
                                text:
                                    "Temperature (°C)"
                            }
                        }
                    }
                }
            }
        );
    }

    if (humidityCanvas) {
        humidityChart = new Chart(
            humidityCanvas,
            {
                type: "line",

                data: {
                    labels,

                    datasets: [
                        {
                            label:
                                "Humidity (%)",

                            data:
                                humidities,

                            tension:
                                0.35
                        }
                    ]
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false
                }
            }
        );
    }
}


/* --------------------------------------------------
   Device settings
-------------------------------------------------- */

async function loadDeviceSettings() {
    if (!selectedDeviceId) {
        return;
    }

    try {
        const url =
            `${SETTINGS_API}?deviceId=` +
            encodeURIComponent(selectedDeviceId);

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(
                `Settings request failed: ${response.status}`
            );
        }

        const settings =
            await response.json();

        const highTempLimitF =
            Number(settings.highTempLimit);

        const highTempLimitC =
            fahrenheitToCelsius(
                highTempLimitF
            );

        const offlineMinutes =
            Number(settings.offlineMinutes);

        const lowBatteryPercent =
            Number(settings.lowBatteryPercent);

        if (
            !Number.isFinite(highTempLimitC) ||
            !Number.isFinite(offlineMinutes) ||
            !Number.isFinite(lowBatteryPercent)
        ) {
            throw new Error(
                "Invalid device settings returned by AWS"
            );
        }

        const alertLimitInput =
            document.getElementById(
                "alertLimit"
            );

        const offlineMinutesInput =
            document.getElementById(
                "offlineMinutes"
            );

        const lowBatteryInput =
            document.getElementById(
                "lowBatteryPercent"
            );

        if (alertLimitInput) {
            alertLimitInput.value =
                highTempLimitC.toFixed(1);
        }

        if (offlineMinutesInput) {
            offlineMinutesInput.value =
                offlineMinutes;
        }

        if (lowBatteryInput) {
            lowBatteryInput.value =
                lowBatteryPercent;
        }

        setText(
            "currentLimit",
            `${highTempLimitC.toFixed(1)} °C`
        );

        setText(
            "saveStatus",
            ""
        );

        const selectedDevice =
            devices.find(
                device =>
                    device.deviceId ===
                    selectedDeviceId
            );

        if (selectedDevice) {
            selectedDevice.highTempLimit =
                highTempLimitF;

            selectedDevice.offlineMinutes =
                offlineMinutes;

            selectedDevice.lowBatteryPercent =
                lowBatteryPercent;
        }

    } catch (error) {
        console.error(
            "Could not load device settings:",
            error
        );

        setText(
            "saveStatus",
            "⚠ Could not load settings for this device."
        );
    }
}


async function saveDeviceSettings() {
    if (!selectedDeviceId) {
        setText(
            "saveStatus",
            "❌ Select a device first."
        );

        return;
    }

    const highTempLimitC =
        Number(
            document
                .getElementById("alertLimit")
                .value
        );

    const highTempLimitF =
        celsiusToFahrenheit(
            highTempLimitC
        );

    const offlineMinutes =
        Number(
            document
                .getElementById("offlineMinutes")
                .value
        );

    const lowBatteryPercent =
        Number(
            document
                .getElementById("lowBatteryPercent")
                .value
        );

    if (
        !Number.isFinite(highTempLimitC) ||
        highTempLimitC < -80 ||
        highTempLimitC > 60
    ) {
        setText(
            "saveStatus",
            "❌ High temperature must be between -80°C and 60°C."
        );

        return;
    }

    if (
        !Number.isFinite(offlineMinutes) ||
        offlineMinutes < 1 ||
        offlineMinutes > 1440
    ) {
        setText(
            "saveStatus",
            "❌ Offline timeout must be between 1 and 1440 minutes."
        );

        return;
    }

    if (
        !Number.isFinite(lowBatteryPercent) ||
        lowBatteryPercent < 1 ||
        lowBatteryPercent > 100
    ) {
        setText(
            "saveStatus",
            "❌ Low battery alert must be between 1% and 100%."
        );

        return;
    }

    try {
        const response = await fetch(
            SETTINGS_API,
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({
                    deviceId:
                        selectedDeviceId,

                    highTempLimit:
                        highTempLimitF,

                    offlineMinutes,

                    lowBatteryPercent
                })
            }
        );

        const result =
            await response.json();

        if (!response.ok) {
            throw new Error(
                result.message ||
                `Save failed: ${response.status}`
            );
        }

        setText(
            "saveStatus",
            "✅ Device settings updated."
        );

        setText(
            "currentLimit",
            `${highTempLimitC.toFixed(1)} °C`
        );

        const selectedDevice =
            devices.find(
                device =>
                    device.deviceId ===
                    selectedDeviceId
            );

        if (selectedDevice) {
            selectedDevice.highTempLimit =
                highTempLimitF;

            selectedDevice.offlineMinutes =
                offlineMinutes;

            selectedDevice.lowBatteryPercent =
                lowBatteryPercent;
        }

        const selectedName =
            document
                .getElementById(
                    "selectedDeviceName"
                )
                ?.textContent ||
            selectedDeviceId;

        addActivity(
            `⚙ Settings updated for ${selectedName}`
        );

    } catch (error) {
        console.error(
            "Could not save device settings:",
            error
        );

        setText(
            "saveStatus",
            "❌ Failed to update device settings."
        );
    }
}


/* --------------------------------------------------
   Email subscription
-------------------------------------------------- */

async function subscribeEmail() {
    const emailInput =
        document.getElementById(
            "emailAddress"
        );

    const email =
        emailInput.value
            .trim()
            .toLowerCase();

    if (!selectedDeviceId) {
        setText(
            "emailStatus",
            "❌ Select a device first."
        );

        return;
    }

    if (
        !email ||
        !email.includes("@")
    ) {
        setText(
            "emailStatus",
            "❌ Enter a valid email address."
        );

        return;
    }

    try {
        const response = await fetch(
            SUBSCRIBE_API,
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({
                    email,
                    deviceId:
                        selectedDeviceId
                })
            }
        );

        const result =
            await response.json();

        if (!response.ok) {
            throw new Error(
                result.message ||
                `Subscription failed: ${response.status}`
            );
        }

        setText(
            "emailStatus",
            result.message ||
            "✅ Check your inbox for confirmation."
        );

        const selectedName =
            document
                .getElementById(
                    "selectedDeviceName"
                )
                ?.textContent ||
            selectedDeviceId;

        addActivity(
            `📧 Subscription requested for ${email} on ${selectedName}`
        );

        emailInput.value = "";

        await loadSubscribers();

    } catch (error) {
        console.error(
            "Could not subscribe email:",
            error
        );

        setText(
            "emailStatus",
            error.message ||
            "❌ Subscription failed."
        );
    }
}


async function loadSubscribers() {
    const container =
        document.getElementById(
            "subscriberList"
        );

    if (!container) {
        return;
    }

    if (!selectedDeviceId) {
        container.textContent =
            "Select a device to load subscribers.";

        setText(
            "subscriberCounts",
            ""
        );

        return;
    }

    container.textContent =
        "Loading subscribers...";

    setText(
        "subscriberCounts",
        ""
    );

    try {
        const url =
            `${SUBSCRIBERS_API}?deviceId=` +
            encodeURIComponent(
                selectedDeviceId
            );

        const response =
            await fetch(url);

        const result =
            await response.json();

        if (!response.ok) {
            const message =
                String(
                    result.message || ""
                );

            if (
                response.status === 400 &&
                message
                    .toLowerCase()
                    .includes("alert topic")
            ) {
                container.textContent =
                    "Email alerts are not configured for this device yet.";

                setText(
                    "subscriberCounts",
                    ""
                );

                return;
            }

            throw new Error(
                message ||
                `Subscriber request failed: ${response.status}`
            );
        }

        container.innerHTML = "";

        const subscribers =
            Array.isArray(
                result.subscribers
            )
                ? result.subscribers
                : [];

        if (subscribers.length === 0) {
            const emptyMessage =
                document.createElement("p");

            emptyMessage.className =
                "subscriber-empty";

            emptyMessage.textContent =
                "No email subscribers for this device.";

            container.appendChild(
                emptyMessage
            );
        }

        for (
            const subscriber
            of subscribers
        ) {
            const row =
                document.createElement(
                    "div"
                );

            row.className =
                "subscriber-row";

            const details =
                document.createElement(
                    "div"
                );

            details.className =
                "subscriber-details";

            const emailLine =
                document.createElement(
                    "strong"
                );

            emailLine.textContent =
                subscriber.email ||
                "Hidden subscriber";

            const statusLine =
                document.createElement(
                    "span"
                );

            const isConfirmed =
                subscriber.status ===
                "Confirmed";

            statusLine.className =
                isConfirmed
                    ? "subscriber-status confirmed"
                    : "subscriber-status pending";

            statusLine.textContent =
                isConfirmed
                    ? "✓ Confirmed"
                    : "⏳ Pending confirmation";

            details.appendChild(
                emailLine
            );

            details.appendChild(
                statusLine
            );

            const removeButton =
                document.createElement(
                    "button"
                );

            removeButton.type =
                "button";

            removeButton.className =
                "remove-subscriber-button";

            removeButton.textContent =
                "Remove";

            const subscriptionArn =
                subscriber.subscriptionArn ||
                "";

            if (
                !isConfirmed ||
                !subscriptionArn ||
                subscriptionArn ===
                    "PendingConfirmation"
            ) {
                removeButton.disabled =
                    true;

                removeButton.title =
                    "Pending subscriptions must be managed in SNS.";
            } else {
                removeButton.addEventListener(
                    "click",
                    () => {
                        removeSubscriber(
                            subscriptionArn,
                            subscriber.email
                        );
                    }
                );
            }

            row.appendChild(details);

            row.appendChild(
                removeButton
            );

            container.appendChild(row);
        }

        setText(
            "subscriberCounts",
            `Confirmed: ${result.confirmedCount ?? 0} | ` +
            `Pending: ${result.pendingCount ?? 0}`
        );

    } catch (error) {
        console.error(
            "Could not load subscribers:",
            error
        );

        container.textContent =
            "Unable to load subscribers.";

        setText(
            "subscriberCounts",
            error.message || ""
        );
    }
}


async function removeSubscriber(
    subscriptionArn,
    maskedEmail
) {
    if (!selectedDeviceId) {
        return;
    }

    const confirmed =
        window.confirm(
            `Remove ${maskedEmail} from alerts for this device?`
        );

    if (!confirmed) {
        return;
    }

    try {
        const response = await fetch(
            UNSUBSCRIBE_API,
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({
                    deviceId:
                        selectedDeviceId,

                    subscriptionArn
                })
            }
        );

        const result =
            await response.json();

        if (!response.ok) {
            throw new Error(
                result.message ||
                `Unsubscribe failed: ${response.status}`
            );
        }

        setText(
            "emailStatus",
            `✅ ${maskedEmail} was removed.`
        );

        addActivity(
            `📧 Removed ${maskedEmail} from selected device`
        );

        await loadSubscribers();

    } catch (error) {
        console.error(
            "Could not remove subscriber:",
            error
        );

        setText(
            "emailStatus",
            `❌ ${
                error.message ||
                "Could not remove subscriber."
            }`
        );
    }
}


/* --------------------------------------------------
   Start dashboard
-------------------------------------------------- */

const deviceSelector =
    document.getElementById(
        "deviceSelector"
    );

if (deviceSelector) {
    deviceSelector.addEventListener(
        "change",
        changeSelectedDevice
    );
}


async function initializeDashboard() {
    await loadDevices();

    /*
     * Refresh the selected device's readings
     * every 15 seconds.
     */
    setInterval(
        loadData,
        15000
    );
}


initializeDashboard();