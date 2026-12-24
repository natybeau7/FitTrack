const planListEl = document.getElementById("plan-list");
const historyListEl = document.getElementById("history-list");
const historySummaryEl = document.getElementById("history-summary");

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

/* ---------- Workout plan cards ---------- */

function buildPlanCard(plan) {
    let card = document.createElement("article");
    card.className = "workout-card";

    let top = document.createElement("div");
    let titleRow = document.createElement("div");
    titleRow.className = "workout-card-top";
    titleRow.appendChild(makeElement("h2", plan.name));

    let badgeClass = "status-badge";
    if (plan.level === "Intermediate" || plan.level === "Custom") {
        badgeClass = "status-badge neutral";
    }
    titleRow.appendChild(makeElement("span", plan.level, badgeClass));
    top.appendChild(titleRow);

    let description = makeElement("p", plan.description);
    description.style.marginTop = "10px";
    top.appendChild(description);
    card.appendChild(top);

    let bottom = document.createElement("div");
    bottom.appendChild(makeElement(
        "p",
        "Duration: " + plan.daysPerWeek + " days/week • " + plan.exerciseCount + " exercises",
        "workout-card-meta"
    ));

    let link = document.createElement("a");
    link.href = "workout-details.html?plan=" + plan.id;
    link.textContent = "View Plan →";
    bottom.appendChild(link);

    if (plan.isCustom) {
        let deleteButton = makeElement("button", "Delete", "delete-meal-btn");
        deleteButton.type = "button";
        deleteButton.style.marginLeft = "10px";
        deleteButton.onclick = function () {
            deletePlan(plan.id);
        };
        bottom.appendChild(deleteButton);
    }

    card.appendChild(bottom);
    return card;
}

async function loadPlans() {
    try {
        let plans = await getFromServer("/api/plans");
        if (plans === null) {
            return;
        }

        planListEl.innerHTML = "";
        for (let i = 0; i < plans.length; i++) {
            planListEl.appendChild(buildPlanCard(plans[i]));
        }
    } catch (error) {
        planListEl.textContent = "Could not load the workout plans.";
    }
}

async function deletePlan(planId) {
    if (!confirm("Delete this plan? Your workout history for this plan will be deleted too.")) {
        return;
    }

    let response = await fetch("/api/plans/" + planId, { method: "DELETE" });
    if (response.status === 401) {
        window.location.href = "login.html";
        return;
    }

    loadPlans();
    loadHistory();
}

/* ---------- Workout history ---------- */

function formatDate(text) {
    let date = new Date(text.replace(" ", "T"));
    return date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
    });
}

async function loadHistory() {
    try {
        let data = await getFromServer("/api/workout-logs");
        if (data === null) {
            return;
        }

        historySummaryEl.textContent = "Total workouts completed: " + data.totalWorkouts;
        historyListEl.innerHTML = "";

        if (data.logs.length === 0) {
            let empty = document.createElement("div");
            empty.className = "empty-state";
            let text = document.createElement("div");
            text.appendChild(makeElement("h3", "No workouts yet"));
            text.appendChild(makeElement("p", "Complete a workout plan and it will appear here."));
            empty.appendChild(text);
            historyListEl.appendChild(empty);
            return;
        }

        for (let i = 0; i < data.logs.length; i++) {
            let card = document.createElement("div");
            card.className = "meal-card";
            let text = document.createElement("div");
            text.appendChild(makeElement("h3", "Completed"));
            text.appendChild(makeElement("p", data.logs[i].planName));
            card.appendChild(text);
            card.appendChild(makeElement("p", formatDate(data.logs[i].completedAt)));
            historyListEl.appendChild(card);
        }
    } catch (error) {
        historyListEl.textContent = "Could not load your workout history.";
    }
}

loadPlans();
loadHistory();
