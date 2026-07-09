const READINGS_API =
    "https://cwtvk1yah9.execute-api.us-east-2.amazonaws.com/readings";

const SETTINGS_API =
    "https://cwtvk1yah9.execute-api.us-east-2.amazonaws.com/settings";

let tempChart;
let humidityChart;

async function loadData() {

    const response = await fetch(READINGS_API);
    const data = await response.json();

    if (data.length === 0) return;

    document.getElementById("temperature").innerHTML =
        data[0].temperatureF + " °F";

    document.getElementById("humidity").innerHTML =
        data[0].humidity + " %";

    const lastReadingTime = new Date(data[0].timestamp);
const now = new Date();

const minutesSinceLastReading =
    (now - lastReadingTime) / 1000 / 60;

if (minutesSinceLastReading > .1) {
    document.getElementById("status").innerHTML =
        "🔴 Offline";
} else {
    document.getElementById("status").innerHTML =
        "🟢 Online";
}

    document.getElementById("lastUpdate").innerHTML =
        "Last Update: " + new Date(data[0].timestamp).toLocaleString();

    const chartData = data.slice().reverse();

    const labels = chartData.map(x =>
        new Date(x.timestamp).toLocaleTimeString());

    const temps = chartData.map(x =>
        parseFloat(x.temperatureF));

    const hums = chartData.map(x =>
        parseFloat(x.humidity));

    if (tempChart) tempChart.destroy();
    if (humidityChart) humidityChart.destroy();

    tempChart = new Chart(
        document.getElementById("tempChart"),
        {
            type: "line",
            data: {
                labels: labels,
                datasets: [{
                    label: "Temperature (°F)",
                    data: temps
                }]
            }
        });

    humidityChart = new Chart(
        document.getElementById("humidityChart"),
        {
            type: "line",
            data: {
                labels: labels,
                datasets: [{
                    label: "Humidity (%)",
                    data: hums
                }]
            }
        });
}

async function saveAlertLimit() {

    const limit =
        document.getElementById("alertLimit").value;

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

    } else {

        document.getElementById("saveStatus").innerHTML =
            "❌ Failed to update.";

    }

}

async function subscribeEmail() {
    const email = document.getElementById("emailAddress").value;

    const response = await fetch(
        "https://cwtvk1yah9.execute-api.us-east-2.amazonaws.com/subscribe",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: email
            })
        }
    );

    if (response.ok) {
        document.getElementById("emailStatus").innerHTML =
            "✅ Confirmation email sent. Check your inbox.";
    } else {
        document.getElementById("emailStatus").innerHTML =
            "❌ Subscription failed.";
    }
}

loadData();

setInterval(loadData, 15000);