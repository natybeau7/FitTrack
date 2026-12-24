const mealMessage = document.getElementById("meal-message");

const dailyCaloriesEl = document.getElementById("daily-calories");
const dailyGoalEl = document.getElementById("daily-goal");
const remainingCaloriesEl = document.getElementById("remaining-calories");
const mealListEl = document.getElementById("meal-list");
const mealHistoryListEl = document.getElementById("meal-history-list");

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

function formatMealType(type) {
    if (!type) return "";
    return type.charAt(0).toUpperCase() + type.slice(1);
}

function showMealMessage(text, isSuccess) {
    mealMessage.textContent = text;
    mealMessage.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

/* ---------- Today's meals ---------- */

async function loadMeals() {
    try {
        let data = await getFromServer("/api/meals");
        if (data === null) {
            return;
        }
        renderMeals(data);
    } catch (error) {
        mealListEl.textContent = "Could not load your meals.";
    }
}

function renderMeals(data) {
    dailyCaloriesEl.textContent = data.totalCalories + " kcal";
    dailyGoalEl.textContent = data.dailyGoal + " kcal";
    if (data.remaining >= 0) {
        remainingCaloriesEl.textContent = data.remaining + " kcal";
    } else {
        remainingCaloriesEl.textContent = Math.abs(data.remaining) + " kcal over";
    }

    let progressFill = document.getElementById("calorie-progress-fill");
    let percentLabel = document.getElementById("calorie-percent-label");
    if (progressFill && percentLabel) {
        let pct = Math.min(100, Math.round((data.totalCalories / data.dailyGoal) * 100));
        progressFill.style.width = pct + "%";
        percentLabel.textContent = pct + "% of " + data.dailyGoal + " kcal";
    }

    showMacros(data.totals);

    mealListEl.innerHTML = "";

    if (data.meals.length === 0) {
        mealListEl.appendChild(makeEmptyState("No meals yet", "Press Add Meal to start tracking."));
        return;
    }

    for (let i = 0; i < data.meals.length; i++) {
        let meal = data.meals[i];
        let card = document.createElement("div");
        card.className = "meal-card";

        // Left side: meal type, name and the details that are known
        let info = document.createElement("div");
        info.className = "meal-info";
        info.appendChild(makeElement("h3", formatMealType(meal.type)));
        info.appendChild(makeElement("p", meal.name, "meal-name"));

        let chips = document.createElement("div");
        chips.className = "chip-row";
        if (meal.protein !== null) { chips.appendChild(makeElement("span", "Protein " + meal.protein + " g", "chip")); }
        if (meal.carbs !== null) { chips.appendChild(makeElement("span", "Carbs " + meal.carbs + " g", "chip")); }
        if (meal.fat !== null) { chips.appendChild(makeElement("span", "Fat " + meal.fat + " g", "chip")); }
        if (meal.serving) { chips.appendChild(makeElement("span", meal.serving, "chip")); }
        if (chips.children.length > 0) {
            info.appendChild(chips);
        }
        card.appendChild(info);

        // Right side: calories and the delete button
        let side = document.createElement("div");
        side.className = "meal-side";
        side.appendChild(makeElement("strong", meal.calories + " kcal", "meal-kcal"));

        let deleteButton = makeElement("button", "Delete", "delete-meal-btn");
        deleteButton.type = "button";
        deleteButton.onclick = function () {
            deleteMeal(meal.id);
        };
        side.appendChild(deleteButton);
        card.appendChild(side);

        mealListEl.appendChild(card);
    }
}

function makeEmptyState(title, text) {
    let box = document.createElement("div");
    box.className = "empty-state";
    box.appendChild(makeElement("h3", title));
    box.appendChild(makeElement("p", text));
    return box;
}

// Shows how today's calories are split between protein, carbs and fat.
// Protein and carbs have 4 calories per gram, fat has 9.
function showMacros(totals) {
    let macroRow = document.getElementById("macro-row");
    let macroNote = document.getElementById("macro-note");
    macroRow.innerHTML = "";

    let names = ["Protein", "Carbs", "Fat"];
    let grams = [totals.protein, totals.carbs, totals.fat];
    let caloriesPerGram = [4, 4, 9];

    let allCalories = 0;
    for (let i = 0; i < grams.length; i++) {
        allCalories += grams[i] * caloriesPerGram[i];
    }

    for (let i = 0; i < names.length; i++) {
        let percent = 0;
        if (allCalories > 0) {
            percent = Math.round((grams[i] * caloriesPerGram[i] / allCalories) * 100);
        }

        let item = document.createElement("div");
        item.className = "macro-item";
        item.appendChild(makeElement("span", names[i] + " (" + percent + "%)", "macro-name"));
        item.appendChild(makeElement("strong", grams[i] + " g", "macro-value"));

        let track = document.createElement("div");
        track.className = "calorie-progress-track";
        let fill = document.createElement("div");
        fill.className = "calorie-progress-fill";
        fill.style.width = percent + "%";
        track.appendChild(fill);
        item.appendChild(track);

        macroRow.appendChild(item);
    }

    if (allCalories === 0) {
        macroNote.textContent = "Add a food from the search to see protein, carbs and fat.";
    } else {
        macroNote.textContent = "Only meals with nutrition details are counted here.";
    }
}

async function deleteMeal(mealId) {
    try {
        let response = await fetch("/api/meals/" + mealId, { method: "DELETE" });
        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }
    } catch (error) {
        showMealMessage("Could not reach the server. Please try again.", false);
        return;
    }
    loadMeals();
}

/* ---------- Meals of previous days ---------- */

function formatDate(text) {
    let parts = text.split("-");
    let date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return date.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}

async function loadMealHistory() {
    try {
        let days = await getFromServer("/api/meals/history");
        if (days === null) {
            return;
        }

        mealHistoryListEl.innerHTML = "";

        if (days.length === 0) {
            mealHistoryListEl.appendChild(makeEmptyState("No earlier meals", "Meals from the last 7 days will appear here."));
            return;
        }

        for (let i = 0; i < days.length; i++) {
            let names = [];
            for (let j = 0; j < days[i].meals.length; j++) {
                names.push(days[i].meals[j].name + " (" + days[i].meals[j].calories + ")");
            }

            let card = document.createElement("div");
            card.className = "meal-card";
            let text = document.createElement("div");
            text.className = "meal-info";
            text.appendChild(makeElement("h3", formatDate(days[i].date)));
            text.appendChild(makeElement("p", names.join(", ")));
            card.appendChild(text);
            card.appendChild(makeElement("strong", days[i].totalCalories + " kcal", "meal-kcal"));
            mealHistoryListEl.appendChild(card);
        }
    } catch (error) {
        mealHistoryListEl.textContent = "Could not load your meal history.";
    }
}

loadMeals();
loadMealHistory();
