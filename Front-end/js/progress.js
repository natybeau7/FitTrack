const currentWeightEl = document.getElementById("current-weight");
const startingWeightEl = document.getElementById("starting-weight");
const weightLostEl = document.getElementById("weight-lost");
const progressExtraEl = document.getElementById("progress-extra");
const weightHistoryList = document.getElementById("weight-history-list");

const weightFormBox = document.getElementById("weight-form-box");
const weightForm = document.getElementById("weight-form");
const newWeightInput = document.getElementById("new-weight");
const weightMessage = document.getElementById("weight-message");

const workoutSummaryEl = document.getElementById("workout-summary");
const workoutHistoryListEl = document.getElementById("workout-history-list");

let weightRecords = [];

// Gets data from the backend. If the session ended, the user goes to the login page.
async function getFromServer(url) {
    let response = await fetch(url);
    if (response.status === 401) {
        window.location.href = "login.html";
        return null;
    }
    let data = await response.json();
    if (!response.ok) {
        throw new Error(data.message);
    }
    return data;
}

function makeElement(tag, text, className) {
    let element = document.createElement(tag);
    element.textContent = text;
    if (className) {
        element.className = className;
    }
    return element;
}

function toggleWeightForm() {
    weightFormBox.classList.toggle("show");
    weightMessage.textContent = "";
    weightMessage.className = "form-message";
}

// The server sends dates like 2026-12-22
function formatDate(text) {
    let parts = text.split("-");
    let date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return date.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric"
    });
}

async function loadWeights() {
    try {
        let data = await getFromServer("/api/weights");
        if (data === null) {
            return;
        }
        weightRecords = data.records;
        renderWeights(data.stats);
    } catch (error) {
        weightHistoryList.textContent = "Could not load your weight records.";
    }
}

function renderWeights(stats) {
    if (stats === null) {
        currentWeightEl.textContent = "-- kg";
        startingWeightEl.textContent = "-- kg";
        weightLostEl.textContent = "0 kg";
        progressExtraEl.textContent = "";
        weightHistoryList.innerHTML = "<p>No weight records yet. Click \"Record New Weight\" to add one.</p>";

        let emptyTrend = document.getElementById("weight-trend-bars");
        if (emptyTrend) {
            emptyTrend.style.display = "none";
        }
        return;
    }

    currentWeightEl.textContent = stats.current.toFixed(1) + " kg";
    startingWeightEl.textContent = stats.starting.toFixed(1) + " kg";

    if (stats.weightLost > 0) {
        weightLostEl.textContent = stats.weightLost.toFixed(1) + " kg lost";
    } else if (stats.weightLost < 0) {
        weightLostEl.textContent = Math.abs(stats.weightLost).toFixed(1) + " kg gained";
    } else {
        weightLostEl.textContent = "0 kg";
    }

    progressExtraEl.textContent =
        "Records: " + stats.totalRecords +
        " • Lowest: " + stats.lowest.toFixed(1) + " kg" +
        " • Highest: " + stats.highest.toFixed(1) + " kg";

    weightHistoryList.innerHTML = "";
    for (let i = 0; i < weightRecords.length; i++) {
        let item = weightRecords[i];

        let row = document.createElement("p");
        row.style.display = "flex";
        row.style.justifyContent = "space-between";
        row.style.alignItems = "center";
        row.style.gap = "12px";
        row.appendChild(makeElement("span", formatDate(item.date) + " — " + item.weightKg.toFixed(1) + " kg"));

        let deleteButton = makeElement("button", "Delete", "delete-meal-btn");
        deleteButton.type = "button";
        deleteButton.onclick = function () {
            deleteWeight(item.id);
        };
        row.appendChild(deleteButton);

        weightHistoryList.appendChild(row);
    }

    // Bars for the 6 most recent records, oldest on the left
    let trendEl = document.getElementById("weight-trend-bars");
    if (trendEl) {
        let recent = weightRecords.slice(0, 6).reverse();
        trendEl.style.display = "flex";
        trendEl.innerHTML = "";

        let minW = recent[0].weightKg;
        let maxW = recent[0].weightKg;
        for (let j = 0; j < recent.length; j++) {
            if (recent[j].weightKg < minW) {
                minW = recent[j].weightKg;
            }
            if (recent[j].weightKg > maxW) {
                maxW = recent[j].weightKg;
            }
        }
        let span = maxW - minW || 1;

        for (let j = 0; j < recent.length; j++) {
            let pct = 35 + ((recent[j].weightKg - minW) / span) * 60;
            let col = document.createElement("div");
            col.className = "weight-bar-col";

            let fill = document.createElement("div");
            fill.className = "weight-bar-fill";
            fill.style.height = pct.toFixed(0) + "%";
            col.appendChild(fill);

            col.appendChild(makeElement("span", recent[j].weightKg.toFixed(1), "weight-bar-label"));
            trendEl.appendChild(col);
        }
    }
}

async function deleteWeight(recordId) {
    if (!confirm("Delete this weight record?")) {
        return;
    }

    try {
        let response = await fetch("/api/weights/" + recordId, { method: "DELETE" });
        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }
    } catch (error) {
        weightHistoryList.textContent = "Could not reach the server. Please try again.";
        return;
    }
    loadWeights();
}

async function saveWeight(weightValue) {
    try {
        let response = await fetch("/api/weights", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ weight: weightValue })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        let result = await response.json();
        if (!response.ok) {
            weightMessage.textContent = result.message;
            weightMessage.classList.add("error-message");
            return;
        }

        newWeightInput.value = "";
        weightMessage.textContent = "Weight recorded successfully!";
        weightMessage.classList.add("success-message");
        loadWeights();
    } catch (error) {
        weightMessage.textContent = "Could not reach the server. Please try again.";
        weightMessage.classList.add("error-message");
    }
}

weightForm.onsubmit = function () {
    let weightValue = Number(newWeightInput.value);
    weightMessage.className = "form-message";

    if (!newWeightInput.value || isNaN(weightValue) || weightValue <= 0) {
        weightMessage.textContent = "Please enter a valid weight greater than 0.";
        weightMessage.classList.add("error-message");
        return false;
    }

    saveWeight(weightValue);
    return false;
};

/* ---------- Workout history ---------- */

function formatDateTime(text) {
    let date = new Date(text.replace(" ", "T"));
    return date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
    });
}

async function loadWorkoutHistory() {
    try {
        let data = await getFromServer("/api/workout-logs");
        if (data === null) {
            return;
        }

        workoutSummaryEl.textContent = "Total workouts completed: " + data.totalWorkouts;
        workoutHistoryListEl.innerHTML = "";

        if (data.logs.length === 0) {
            let empty = document.createElement("div");
            empty.className = "meal-card";
            let text = document.createElement("div");
            text.appendChild(makeElement("h3", "No workouts yet"));
            text.appendChild(makeElement("p", "Complete a workout plan and it will appear here."));
            empty.appendChild(text);
            workoutHistoryListEl.appendChild(empty);
            return;
        }

        for (let i = 0; i < data.logs.length; i++) {
            let card = document.createElement("div");
            card.className = "meal-card";
            let text = document.createElement("div");
            text.appendChild(makeElement("h3", "Completed"));
            text.appendChild(makeElement("p", data.logs[i].planName));
            card.appendChild(text);
            card.appendChild(makeElement("p", formatDateTime(data.logs[i].completedAt)));
            workoutHistoryListEl.appendChild(card);
        }
    } catch (error) {
        workoutHistoryListEl.textContent = "Could not load your workout history.";
    }
}

loadWeights();
loadWorkoutHistory();
