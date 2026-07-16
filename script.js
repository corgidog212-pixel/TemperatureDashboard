const API_BASE =
    "https://cwtvk1yah9.execute-api.us-east-2.amazonaws.com";

const READINGS_API = `${API_BASE}/readings`;
const DEVICES_API = `${API_BASE}/devices`;
const SETTINGS_API = `${API_BASE}/settings`;
const SUBSCRIBE_API = `${API_BASE}/subscribe`;

let devices = [];
let selectedDeviceId = "";

let tempChart;
let humidityChart;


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


function setText(elementId, value) {
    const element = document.getElementById(elementId);

    if (element) {
        element.textContent = value;
    }
}


function formatUptime(rawSeconds) {
    const seconds = Number(rawSeconds);

    if (!Number.isFinite(seconds)) {
        return "--";
    }

    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (days > 0) {
        return `${days}d ${hours}h ${minutes}m`;
    }

    if (hours > 0) {
        return `${hours}h ${minutes}m`;
    }

    return `${minutes}m`;
}


async function loadDevices() {
    const selector = document.getElementById("deviceSelector");

    try {
        const response = await fetch(DEVICES_API);

        if (!response.ok) {
            throw new Error(
                `Devices request failed: ${response.status}`
            );
        }

        const result = await response.json();

        if (!Array.isArray(result) || result.length === 0) {
            throw new Error("No enabled devices were returned");
        }

        devices = result;
        selector.innerHTML = "";

        for (const device of devices) {
            const option = document.createElement("option");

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

        await loadData();

    } catch (error) {
        console.error("Could not load devices:", error);

        selector.innerHTML =
            '<option value="">Could not load devices</option>';

        setText("selectedDeviceName", "Device list unavailable");
        setText("selectedDeviceLocation", "--");
        setText("status", "⚠️ Error");

        addActivity("Failed to load device list");
    }
}


function updateSelectedDeviceInformation() {
    const selectedDevice = devices.find(
        device => device.deviceId === selectedDeviceId
    );

    if (!selectedDevice) {
        return;
    }

    const name =
        selectedDevice.deviceName || selectedDevice.deviceId;

    const location =
        selectedDevice.location || "Location not set";

    setText("selectedDeviceName", name);
    setText("selectedDeviceLocation", location);

    setText("deviceName", name);
    setText("deviceLocation", location);
    setText("deviceId", selectedDevice.deviceId);
}


async function changeSelectedDevice() {
    const selector = document.getElementById("deviceSelector");

    selectedDeviceId = selector.value;

    updateSelectedDeviceInformation();
    clearDisplayedReadings();

    const selectedName =
        document.getElementById("selectedDeviceName")?.textContent ||
        selectedDeviceId;

    addActivity(`Selected ${selectedName}`);

    await loadData();
}


function clearDisplayedReadings() {
    setText("temperature", "-- °F");
    setText("humidity", "-- %");
    setText("status", "Loading...");
    setText("batteryVoltage", "-- V");
    setText("signalStrength", "-- dBm");

    setText("powerSource", "--");
    setText("firmwareVersion", "--");
    setText("batteryInfo", "--");
    setText("batteryPercent", "--");
    setText("signalInfo", "--");
    setText("uptime", "--");
    setText("lastUpdate", "--");
    setText("timeSince", "--");

    if (tempChart) {
        tempChart.destroy();
        tempChart = null;
    }

    if (humidityChart) {
        humidityChart.destroy();
        humidityChart = null;
    }
}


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
            addActivity("No readings found for selected device");
            return;
        }

        const latest = data[0];

        setText(
            "temperature",
            `${latest.temperatureF ?? "--"} °F`
        );

        setText(
            "humidity",
            `${latest.humidity ?? "--"} %`
        );

        setText(
            "firmwareVersion",
            latest.firmwareVersion || "--"
        );

        const batteryVoltage =
            Number(latest.batteryVoltage);

        if (Number.isFinite(batteryVoltage)) {
            setText(
                "batteryInfo",
                `${batteryVoltage.toFixed(2)} V`
            );

            setText(
                "batteryVoltage",
                `${batteryVoltage.toFixed(2)} V`
            );
        } else {
            setText("batteryInfo", "--");
            setText("batteryVoltage", "-- V");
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
            Number(latest.signalStrength);

        if (Number.isFinite(signalStrength)) {
            setText(
                "signalInfo",
                `${signalStrength.toFixed(1)} dBm`
            );

            setText(
                "signalStrength",
                `${signalStrength.toFixed(1)} dBm`
            );
        } else {
            setText("signalInfo", "--");
            setText("signalStrength", "-- dBm");
        }

        setText(
            "powerSource",
            latest.powerSource || "--"
        );

        setText(
            "uptime",
            formatUptime(latest.uptime)
        );

        const lastReadingTime =
            new Date(latest.timestamp);

        const now = new Date();

        const minutesSinceLastReading =
            (now - lastReadingTime) / 1000 / 60;

        setText(
            "lastUpdate",
            lastReadingTime.toLocaleString()
        );

        setText(
            "timeSince",
            `${minutesSinceLastReading.toFixed(1)} min ago`
        );

        const statusElement =
            document.getElementById("status");

        if (minutesSinceLastReading > 10) {
            statusElement.textContent = "🔴 Offline";
            statusElement.className = "metric offline";
        } else {
            statusElement.textContent = "🟢 Online";
            statusElement.className = "metric online";
        }

        updateCharts(data);

    } catch (error) {
        console.error("Could not load readings:", error);

        setText("status", "⚠️ Error");
        addActivity("Failed to load sensor readings");
    }
}


function updateCharts(data) {
    const chartData = data
        .slice()
        .reverse()
        .filter(item => {
            return (
                Number.isFinite(Number(item.temperatureF)) &&
                Number.isFinite(Number(item.humidity))
            );
        });

    const labels = chartData.map(item =>
        new Date(item.timestamp).toLocaleTimeString()
    );

    const temperatures = chartData.map(item =>
        Number(item.temperatureF)
    );

    const humidities = chartData.map(item =>
        Number(item.humidity)
    );

    if (tempChart) {
        tempChart.destroy();
    }

    if (humidityChart) {
        humidityChart.destroy();
    }

    tempChart = new Chart(
        document.getElementById("tempChart"),
        {
            type: "line",
            data: {
                labels,
                datasets: [
                    {
                        label: "Temperature (°F)",
                        data: temperatures,
                        tension: 0.35
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false
            }
        }
    );

    humidityChart = new Chart(
        document.getElementById("humidityChart"),
        {
            type: "line",
            data: {
                labels,
                datasets: [
                    {
                        label: "Humidity (%)",
                        data: humidities,
                        tension: 0.35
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


async function loadAlertSettings() {
    try {
        const response = await fetch(SETTINGS_API);

        if (!response.ok) {
            throw new Error(
                `Settings request failed: ${response.status}`
            );
        }

        const settings = await response.json();
        const limit = Number(settings.highTempLimit);

        if (!Number.isFinite(limit)) {
            throw new Error("Invalid alert limit returned by AWS");
        }

        document.getElementById("alertLimit").value = limit;

        setText("currentLimit", `${limit} °F`);
        setText("saveStatus", "");

    } catch (error) {
        console.error("Could not load alert settings:", error);

        setText(
            "saveStatus",
            "⚠ Could not load the saved alert limit."
        );
    }
}


async function saveAlertLimit() {
    const limitInput =
        document.getElementById("alertLimit");

    const limit = Number(limitInput.value);

    if (
        !Number.isFinite(limit) ||
        limit < 32 ||
        limit > 150
    ) {
        setText(
            "saveStatus",
            "❌ Enter a limit between 32°F and 150°F."
        );

        return;
    }

    try {
        const response = await fetch(
            SETTINGS_API,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    highTempLimit: limit
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.message ||
                `Save failed: ${response.status}`
            );
        }

        setText(
            "saveStatus",
            "✅ Alert limit updated."
        );

        setText(
            "currentLimit",
            `${limit} °F`
        );

        addActivity(
            `⚙ Alert limit changed to ${limit} °F`
        );

    } catch (error) {
        console.error("Could not save alert limit:", error);

        setText(
            "saveStatus",
            "❌ Failed to update alert limit."
        );
    }
}


async function subscribeEmail() {
    const emailInput =
        document.getElementById("emailAddress");

    const email =
        emailInput.value.trim().toLowerCase();

    if (!selectedDeviceId) {
        setText(
            "emailStatus",
            "❌ Select a device first."
        );

        return;
    }

    if (!email || !email.includes("@")) {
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
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email,
                    deviceId: selectedDeviceId
                })
            }
        );

        const result = await response.json();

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
            document.getElementById("selectedDeviceName")
                ?.textContent || selectedDeviceId;

        addActivity(
            `📧 Subscription requested for ${email} on ${selectedName}`
        );

        emailInput.value = "";

    } catch (error) {
        console.error("Could not subscribe email:", error);

        setText(
            "emailStatus",
            "❌ Subscription failed."
        );
    }
}


document
    .getElementById("deviceSelector")
    .addEventListener(
        "change",
        changeSelectedDevice
    );


async function initializeDashboard() {
    await loadAlertSettings();
    await loadDevices();

    setInterval(loadData, 15000);
}


initializeDashboard();