const READINGS_API =
    "https://cwtvk1yah9.execute-api.us-east-2.amazonaws.com/readings";

const SETTINGS_API =
    "https://cwtvk1yah9.execute-api.us-east-2.amazonaws.com/settings";

const SUBSCRIBE_API =
    "https://cwtvk1yah9.execute-api.us-east-2.amazonaws.com/subscribe";

let tempChart;
let humidityChart;

function addActivity(message) {
    const log = document.getElementById("activityLog");
    const item = document.createElement("div");

    item.className = "activity-item";
    item.textContent =
        `${new Date().toLocaleTimeString()} — ${message}`;

    log.prepend(item);
}

async function loadData() {
    try {
        const response = await fetch(READINGS_API);

        if (!response.ok) {
            throw new Error(`Readings request failed: ${response.status}`);
        }

        const data = await response.json();

        if (!Array.isArray(data) || data.length === 0) {
            addActivity("No sensor data found");
            document.getElementById("status").textContent = "⚠️ No Data";
            return;
        }

        const latest = data[0];

        document.getElementById("temperature").textContent =
            `${latest.temperatureF} °F`;

        document.getElementById("humidity").textContent =
            `${latest.humidity} %`;

        document.getElementById("deviceId").textContent =
            latest.deviceId || "--";

        document.getElementById("firmwareVersion").textContent =
            latest.firmwareVersion || "Coming Soon";

        document.getElementById("batteryInfo").textContent =
            latest.batteryVoltage
                ? `${latest.batteryVoltage} V`
                : "Coming Soon";

        document.getElementById("batteryVoltage").textContent =
            latest.batteryVoltage
                ? `${latest.batteryVoltage} V`
                : "Coming Soon";

        document.getElementById("signalInfo").textContent =
            latest.signalStrength
                ? `${latest.signalStrength} dBm`
                : "Coming Soon";

        document.getElementById("signalStrength").textContent =
            latest.signalStrength
                ? `${latest.signalStrength} dBm`
                : "Coming Soon";

        const lastReadingTime = new Date(latest.timestamp);
        const now = new Date();

        const minutesSinceLastReading =
            (now - lastReadingTime) / 1000 / 60;

        document.getElementById("lastUpdate").textContent =
            lastReadingTime.toLocaleString();

        document.getElementById("timeSince").textContent =
            `${minutesSinceLastReading.toFixed(1)} min ago`;

        const statusElement = document.getElementById("status");

        if (minutesSinceLastReading > 10) {
            statusElement.textContent = "🔴 Offline";
            statusElement.className = "metric offline";
        } else {
            statusElement.textContent = "🟢 Online";
            statusElement.className = "metric online";
        }

        updateCharts(data);

    } catch (error) {
        console.error("Could not load sensor data:", error);

        document.getElementById("status").textContent = "⚠️ Error";
        addActivity("Failed to load sensor data");
    }
}

async function loadAlertSettings() {
    try {
        const response = await fetch(SETTINGS_API);

        if (!response.ok) {
            throw new Error(`Settings request failed: ${response.status}`);
        }

        const settings = await response.json();
        const limit = Number(settings.highTempLimit);

        if (!Number.isFinite(limit)) {
            throw new Error("Invalid alert limit returned by AWS");
        }

        document.getElementById("alertLimit").value = limit;

        document.getElementById("currentLimit").textContent =
            `${limit} °F`;

        document.getElementById("saveStatus").textContent =
            "";

    } catch (error) {
        console.error("Could not load alert settings:", error);

        document.getElementById("saveStatus").textContent =
            "⚠ Could not load the saved alert limit.";
    }
}

function updateCharts(data) {
    const chartData = data.slice().reverse();

    const labels = chartData.map(item =>
        new Date(item.timestamp).toLocaleTimeString()
    );

    const temperatures = chartData.map(item =>
        parseFloat(item.temperatureF)
    );

    const humidities = chartData.map(item =>
        parseFloat(item.humidity)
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
                responsive: true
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
                responsive: true
            }
        }
    );
}

async function saveAlertLimit() {
    const limitInput = document.getElementById("alertLimit");
    const limit = Number(limitInput.value);

    if (!Number.isFinite(limit) || limit < 32 || limit > 150) {
        document.getElementById("saveStatus").textContent =
            "❌ Enter a limit between 32°F and 150°F.";
        return;
    }

    try {
        const response = await fetch(SETTINGS_API, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                highTempLimit: limit
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.message || `Save failed: ${response.status}`
            );
        }

        document.getElementById("saveStatus").textContent =
            "✅ Alert limit updated.";

        document.getElementById("currentLimit").textContent =
            `${limit} °F`;

        limitInput.value = limit;

        addActivity(`⚙ Alert limit changed to ${limit} °F`);

    } catch (error) {
        console.error("Could not save alert limit:", error);

        document.getElementById("saveStatus").textContent =
            "❌ Failed to update alert limit.";
    }
}

async function subscribeEmail() {
    const emailInput = document.getElementById("emailAddress");
    const email = emailInput.value.trim();

    if (!email) {
        document.getElementById("emailStatus").textContent =
            "❌ Enter an email address.";
        return;
    }

    try {
        const response = await fetch(SUBSCRIBE_API, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.message || `Subscription failed: ${response.status}`
            );
        }

        document.getElementById("emailStatus").textContent =
            "✅ Confirmation email requested. Check inbox and spam.";

        addActivity(`📧 Subscription requested for ${email}`);

        emailInput.value = "";

    } catch (error) {
        console.error("Could not subscribe email:", error);

        document.getElementById("emailStatus").textContent =
            "❌ Subscription failed.";
    }
}

loadData();
loadAlertSettings();

setInterval(loadData, 15000);