// The goal shown in the "This Week" box
const weeklyWorkoutGoal = 3;

function makeElement(tag, text, className) {
    let element = document.createElement(tag);
    element.textContent = text;
    if (className) {
        element.className = className;
    }
    return element;
}

function setText(id, text) {
    document.getElementById(id).textContent = text;
}

// The server sends times like 2026-12-22 23:53:01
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

function showError(text) {
    setText("dash-stats", text);
}

/* ---------- Main dashboard data ---------- */

function showGreeting(data) {
    let firstName = data.fullName.split(" ")[0];
    setText("dash-greeting", "Welcome back, " + firstName);

    let today = new Date();
    setText("dash-date", today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }));

    let summary = "";
    if (data.workouts.today > 0) {
        summary = "Great job, you already trained today.";
    } else {
        summary = "You have not trained yet today. A short workout counts.";
    }
    setText("dash-summary", summary);
}

function showCards(data) {
    setText("dash-workouts", String(data.workouts.today));

    if (data.currentWeight !== null) {
        setText("dash-weight", data.currentWeight.toFixed(1) + " kg");
    }

    if (data.weightLost !== null) {
        if (data.weightLost > 0) {
            setText("dash-weight-note", data.weightLost.toFixed(1) + " kg lost since you started");
        } else if (data.weightLost < 0) {
            setText("dash-weight-note", Math.abs(data.weightLost).toFixed(1) + " kg gained since you started");
        } else {
            setText("dash-weight-note", "No change since you started");
        }
    }

    if (data.bmi !== null) {
        setText("dash-bmi", data.bmi.bmi.toFixed(1));
        setText("dash-bmi-note", data.bmi.category);
    }

    setText("dash-calories", data.calories.today + " kcal");
    if (data.calories.remaining >= 0) {
        setText("dash-calories-note", data.calories.remaining + " kcal left of " + data.calories.goal);
    } else {
        setText("dash-calories-note", Math.abs(data.calories.remaining) + " kcal over the goal");
    }
}

function showWeek(data) {
    let done = data.workouts.thisWeek;
    let percent = Math.min(100, Math.round((done / weeklyWorkoutGoal) * 100));
    document.getElementById("week-progress-fill").style.width = percent + "%";

    setText("week-text", done + " of " + weeklyWorkoutGoal + " workouts completed this week");
    setText("week-total", "All-time workouts: " + data.workouts.total);
}

function showCalories(data) {
    let percent = Math.min(100, Math.round((data.calories.today / data.calories.goal) * 100));
    document.getElementById("dash-calorie-fill").style.width = percent + "%";
    setText("dash-calorie-text", data.calories.today + " of " + data.calories.goal + " kcal (" + percent + "%)");
}

function showRecentActivity(data) {
    let listEl = document.getElementById("recent-activity-list");
    if (data.recentActivity.length === 0) {
        return;
    }

    listEl.innerHTML = "";
    for (let i = 0; i < data.recentActivity.length; i++) {
        let item = data.recentActivity[i];

        let row = document.createElement("div");
        row.className = "activity-card";

        let text = document.createElement("div");
        text.appendChild(makeElement("h3", item.title));
        text.appendChild(makeElement("p", item.description));
        row.appendChild(text);

        row.appendChild(makeElement("span", formatDateTime(item.happenedAt), "activity-time"));
        listEl.appendChild(row);
    }
}

async function loadDashboard() {
    try {
        let response = await fetch("/api/dashboard");
        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }
        if (!response.ok) {
            showError("Could not load your dashboard. Please try again.");
            return;
        }

        let data = await response.json();
        showGreeting(data);
        showCards(data);
        showWeek(data);
        showCalories(data);
        showRecentActivity(data);
    } catch (error) {
        showError("Could not reach the server. Please try again.");
    }
}

/* ---------- Today's protein, carbs and fat (from the meals) ---------- */

function showMacros(totals) {
    let macrosEl = document.getElementById("dash-macros");
    macrosEl.innerHTML = "";

    let names = ["Protein", "Carbs", "Fat"];
    let values = [totals.protein, totals.carbs, totals.fat];
    for (let i = 0; i < names.length; i++) {
        let item = document.createElement("div");
        item.className = "macro-item";
        item.appendChild(makeElement("span", names[i], "macro-name"));
        item.appendChild(makeElement("strong", values[i] + " g", "macro-value"));
        macrosEl.appendChild(item);
    }
}

async function loadMacros() {
    try {
        let response = await fetch("/api/meals");
        if (response.ok) {
            let data = await response.json();
            showMacros(data.totals);
        }
    } catch (error) {
        // The macro boxes simply stay empty
    }
}

/* ---------- Weight trend (from the weight records) ---------- */

function showWeightTrend(records) {
    let trendEl = document.getElementById("dash-weight-trend");

    if (records.length === 0) {
        trendEl.innerHTML = "";
        let empty = document.createElement("div");
        empty.className = "empty-state";
        empty.appendChild(makeElement("h3", "No weight records yet"));
        empty.appendChild(makeElement("p", "Record your weight to see your trend."));
        trendEl.appendChild(empty);
        return;
    }

    // The newest record comes first, so the 6 newest are turned around (oldest on the left)
    let recent = records.slice(0, 6).reverse();

    let smallest = recent[0].weightKg;
    let biggest = recent[0].weightKg;
    for (let i = 0; i < recent.length; i++) {
        if (recent[i].weightKg < smallest) {
            smallest = recent[i].weightKg;
        }
        if (recent[i].weightKg > biggest) {
            biggest = recent[i].weightKg;
        }
    }
    let range = biggest - smallest || 1;

    trendEl.innerHTML = "";
    trendEl.className = "weight-trend-bars";
    for (let i = 0; i < recent.length; i++) {
        let height = 35 + ((recent[i].weightKg - smallest) / range) * 60;

        let column = document.createElement("div");
        column.className = "weight-bar-col";

        let bar = document.createElement("div");
        bar.className = "weight-bar-fill";
        bar.style.height = Math.round(height) + "%";
        column.appendChild(bar);

        column.appendChild(makeElement("span", recent[i].weightKg.toFixed(1), "weight-bar-label"));
        trendEl.appendChild(column);
    }
    setText("dash-weight-text", "Your last " + recent.length + " weight records, in kg.");
}

async function loadWeightTrend() {
    try {
        let response = await fetch("/api/weights");
        if (response.ok) {
            let data = await response.json();
            showWeightTrend(data.records);
        }
    } catch (error) {
        // The trend box simply stays empty
    }
}

loadDashboard();
loadMacros();
loadWeightTrend();
