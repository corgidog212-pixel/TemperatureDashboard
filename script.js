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
    item.innerHTML = `${new Date().toLocaleTimeString()} — ${message}`;

    log.prepend(item);
}

async function loadData() {
    try {
        const response = await fetch(READINGS_API);
        const data = await response.json();

        if (!data || data.length === 0) {
            addActivity("No sensor data found");
            return;
        }

        const latest = data[0];

        document.getElementById("temperature").innerHTML =
            `${latest.temperatureF} °F`;

        document.getElementById("humidity").innerHTML =
            `${latest.humidity} %`;

        document.getElementById("deviceId").innerHTML =
            latest.deviceId || "--";

        document.getElementById("firmwareVersion").innerHTML =
            latest.firmwareVersion || "Coming Soon";

        document.getElementById("batteryInfo").innerHTML =
            latest.batteryVoltage ? `${latest.batteryVoltage} V` : "Coming Soon";

        document.getElementById("batteryVoltage").innerHTML =
            latest.batteryVoltage ? `${latest.batteryVoltage} V` : "Coming Soon";

        document.getElementById("signalInfo").innerHTML =
            latest.signalStrength ? `${latest.signalStrength} dBm` : "Coming Soon";

        document.getElementById("signalStrength").innerHTML =
            latest.signalStrength ? `${latest.signalStrength} dBm` : "Coming Soon";

        const lastReadingTime = new Date(latest.timestamp);
        const now = new Date();

        const minutesSinceLastReading =
            (now - lastReadingTime) / 1000 / 60;

        document.getElementById("lastUpdate").innerHTML =
            lastReadingTime.toLocaleString();

        document.getElementById("timeSince").innerHTML =
            `${minutesSinceLastReading.toFixed(1)} min ago`;

        const statusElement = document.getElementById("status");

        if (minutesSinceLastReading > 10) {
            statusElement.innerHTML = "🔴 Offline";
            statusElement.className = "metric offline";
        } else {
            statusElement.innerHTML = "🟢 Online";
            statusElement.className = "metric online";
        }

        updateCharts(data);

    } catch (error) {
        console.error(error);
        addActivity("Failed to load sensor data");
        document.getElementById("status").innerHTML = "⚠️ Error";
    }
}

function updateCharts(data) {
    const chartData = data.slice().reverse();

    const labels = chartData.map(x =>
        new Date(x.timestamp).toLocaleTimeString()
    );

    const temps = chartData.map(x =>
        parseFloat(x.temperatureF)
    );

    const hums = chartData.map(x =>
        parseFloat(x.humidity)
    );

    if (tempChart) tempChart.destroy();
    if (humidityChart) humidityChart.destroy();

    tempChart = new Chart(document.getElementById("tempChart"), {
        type: "line",
        data: {
            labels: labels,
            datasets: [{
                label: "Temperature (°F)",
                data: temps,
                tension: 0.35
            }]
        },
        options: {
            responsive: true
        }
    });

    humidityChart = new Chart(document.getElementById("humidityChart"), {
        type: "line",
        data: {
            labels: labels,
            datasets: [{
                label: "Humidity (%)",
                data: hums,
                tension: 0.35
            }]
        },
        options: {
            responsive: true
        }
    });
}

async function saveAlertLimit() {
    const limit = document.getElementById("alertLimit").value;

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

        if (response.ok) {
            document.getElementById("saveStatus").innerHTML =
                "✅ Alert limit updated.";

            document.getElementById("currentLimit").innerHTML =
                `${limit} °F`;

            addActivity(`⚙ Alert limit changed to ${limit} °F`);
        } else {
            document.getElementById("saveStatus").innerHTML =
                "❌ Failed to update alert limit.";
        }

    } catch (error) {
        console.error(error);
        document.getElementById("saveStatus").innerHTML =
            "❌ Network error.";
    }
}

async function subscribeEmail() {
    const email = document.getElementById("emailAddress").value;

    try {
        const response = await fetch(SUBSCRIBE_API, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: email
            })
        });

        if (response.ok) {
            document.getElementById("emailStatus").innerHTML =
                "✅ Confirmation email requested. Check inbox/spam.";

            addActivity(`📧 Subscription requested for ${email}`);
        } else {
            document.getElementById("emailStatus").innerHTML =
                "❌ Subscription failed.";
        }

    } catch (error) {
        console.error(error);
        document.getElementById("emailStatus").innerHTML =
            "❌ Network error.";
    }
}

loadData();
setInterval(loadData, 15000);