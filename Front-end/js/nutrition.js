const DAILY_GOAL = 2000;

const mealForm = document.getElementById("meal-form");
const mealNameInput = document.getElementById("meal-name");
const mealTypeSelect = document.getElementById("meal-type");
const caloriesInput = document.getElementById("calories");
const mealMessage = document.getElementById("meal-message");

const dailyCaloriesEl = document.getElementById("daily-calories");
const dailyGoalEl = document.getElementById("daily-goal");
const remainingCaloriesEl = document.getElementById("remaining-calories");
const mealListEl = document.getElementById("meal-list");

let meals = [];

function loadMeals() {
    let saved = localStorage.getItem("fittrack_meals");
    if (saved) {
        meals = JSON.parse(saved);
    } else {
        meals = [];
    }
    renderMeals();
}

function saveMeals() {
    localStorage.setItem("fittrack_meals", JSON.stringify(meals));
}

function formatMealType(type) {
    if (!type) return "";
    return type.charAt(0).toUpperCase() + type.slice(1);
}

function renderMeals() {
    let totalCalories = 0;
    for (let i = 0; i < meals.length; i++) {
        totalCalories += meals[i].calories;
    }

    let remaining = DAILY_GOAL - totalCalories;

    dailyCaloriesEl.textContent = totalCalories + " kcal";
    dailyGoalEl.textContent = DAILY_GOAL + " kcal";
    if (remaining >= 0) {
        remainingCaloriesEl.textContent = remaining + " kcal";
    } else {
        remainingCaloriesEl.textContent = Math.abs(remaining) + " kcal over";
    }

    // Update CSS calorie progress bar if present
    let progressFill = document.getElementById("calorie-progress-fill");
    let percentLabel = document.getElementById("calorie-percent-label");
    if (progressFill && percentLabel) {
        let pct = Math.min(100, Math.round((totalCalories / DAILY_GOAL) * 100));
        progressFill.style.width = pct + "%";
        percentLabel.textContent = pct + "% of " + DAILY_GOAL + " kcal";
    }

    mealListEl.innerHTML = "";

    if (meals.length === 0) {
        mealListEl.innerHTML =
            '<div class="meal-card">' +
            '<h3>No meals yet</h3>' +
            '<p>Add your first meal above to start tracking.</p>' +
            '</div>';
        return;
    }

    for (let i = 0; i < meals.length; i++) {
        let meal = meals[i];
        let card = document.createElement("div");
        card.className = "meal-card";
        card.innerHTML =
            "<h3>" + formatMealType(meal.type) + "</h3>" +
            "<p>" + meal.name + "</p>" +
            "<p>" + meal.calories + " kcal</p>" +
            '<button type="button" class="delete-meal-btn" onclick="deleteMeal(' + i + ')">Delete</button>';
        mealListEl.appendChild(card);
    }
}

function deleteMeal(index) {
    meals.splice(index, 1);
    saveMeals();
    renderMeals();
}

mealForm.onsubmit = function () {
    let name = mealNameInput.value.trim();
    let type = mealTypeSelect.value;
    let calories = Number(caloriesInput.value);

    mealMessage.className = "form-message";

    if (name === "") {
        mealMessage.textContent = "Please enter a meal name.";
        mealMessage.classList.add("error-message");
        return false;
    }

    if (type === "") {
        mealMessage.textContent = "Please select a meal type.";
        mealMessage.classList.add("error-message");
        return false;
    }

    if (!caloriesInput.value || isNaN(calories) || calories <= 0) {
        mealMessage.textContent = "Please enter valid calories greater than 0.";
        mealMessage.classList.add("error-message");
        return false;
    }

    let newMeal = {
        name: name,
        type: type,
        calories: calories
    };

    meals.push(newMeal);
    saveMeals();
    renderMeals();

    if (typeof addRecentActivity === "function") {
        addRecentActivity("Added Meal", name + " (" + calories + " kcal)");
    }

    mealForm.reset();
    mealMessage.textContent = "Meal added successfully!";
    mealMessage.classList.add("success-message");

    return false;
};

loadMeals();
