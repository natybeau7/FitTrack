const mealForm = document.getElementById("meal-form");
const mealNameInput = document.getElementById("meal-name");
const mealTypeSelect = document.getElementById("meal-type");
const caloriesInput = document.getElementById("calories");
const mealMessage = document.getElementById("meal-message");
const saveMealButton = document.getElementById("save-meal-btn");

const proteinInput = document.getElementById("protein");
const carbsInput = document.getElementById("carbs");
const fatInput = document.getElementById("fat");
const selectedFoodBox = document.getElementById("selected-food");
const selectedFoodName = document.getElementById("selected-food-name");
const servingSelect = document.getElementById("serving-select");
const quantityInput = document.getElementById("quantity");

// The food the user chose from the search results (null when typing a meal by hand)
let selectedFood = null;
// The serving sizes of the chosen food: { label, grams }. Saved foods have one serving without grams.
let servingOptions = [];

const foodSearchInput = document.getElementById("food-search");
const foodSearchMessage = document.getElementById("food-search-message");
const foodResultsEl = document.getElementById("food-results");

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

function showMealMessage(text, isSuccess) {
    mealMessage.textContent = text;
    mealMessage.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

async function saveMeal(name, type, calories) {
    saveMealButton.disabled = true;

    try {
        let response = await fetch("/api/meals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: name,
                type: type,
                calories: calories,
                protein: proteinInput.value,
                carbs: carbsInput.value,
                fat: fatInput.value,
                serving: getServingText(),
                foodSource: selectedFood ? selectedFood.source : "manual"
            })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        let result = await response.json();
        if (!response.ok) {
            showMealMessage(result.message, false);
            saveMealButton.disabled = false;
            return;
        }

        // The button stays disabled so the meal cannot be saved twice
        showMealMessage("Meal added successfully! Taking you back to Nutrition...", true);
        setTimeout(function () {
            window.location.href = "nutrition.html";
        }, 1000);
    } catch (error) {
        showMealMessage("Could not reach the server. Please try again.", false);
        saveMealButton.disabled = false;
    }
}

mealForm.onsubmit = function () {
    let name = mealNameInput.value.trim();
    let type = mealTypeSelect.value;
    let calories = Number(caloriesInput.value);

    if (name === "") {
        showMealMessage("Please enter a meal name.", false);
        return false;
    }

    if (type === "") {
        showMealMessage("Please select a meal type.", false);
        return false;
    }

    if (!caloriesInput.value || isNaN(calories) || calories <= 0) {
        showMealMessage("Please enter valid calories greater than 0.", false);
        return false;
    }

    saveMeal(name, type, calories);
    return false;
};

/* ---------- Serving size and quantity ---------- */

function getServingText() {
    if (selectedFood === null) {
        return "";
    }
    return quantityInput.value + " x " + servingSelect.options[servingSelect.selectedIndex].text;
}

// A number rounded to 1 decimal, or "" when the value is not known
function formatAmount(value) {
    if (value === null) {
        return "";
    }
    return Math.round(value * 10) / 10;
}

// Works out calories, protein, carbs and fat for the chosen serving and quantity
function updateAmounts() {
    let quantity = Number(quantityInput.value);
    if (selectedFood === null || isNaN(quantity) || quantity <= 0) {
        return;
    }

    let serving = servingOptions[servingSelect.selectedIndex];

    // USDA values are for 100 g. Saved foods are already for one serving.
    let multiplier = quantity;
    if (selectedFood.source === "usda") {
        multiplier = quantity * serving.grams / 100;
    }

    caloriesInput.value = Math.max(1, Math.round(selectedFood.calories * multiplier));
    proteinInput.value = selectedFood.protein === null ? "" : formatAmount(selectedFood.protein * multiplier);
    carbsInput.value = selectedFood.carbs === null ? "" : formatAmount(selectedFood.carbs * multiplier);
    fatInput.value = selectedFood.fat === null ? "" : formatAmount(selectedFood.fat * multiplier);
}

function fillServingSelect() {
    servingSelect.innerHTML = "";
    for (let i = 0; i < servingOptions.length; i++) {
        let option = document.createElement("option");
        option.value = i;
        option.textContent = servingOptions[i].label;
        servingSelect.appendChild(option);
    }
}

async function chooseFood(food) {
    selectedFood = food;
    mealNameInput.value = food.name;
    quantityInput.value = 1;

    if (food.source === "usda") {
        servingOptions = [{ label: "100 g", grams: 100 }];
    } else {
        servingOptions = [{ label: food.serving, grams: null }];
    }
    fillServingSelect();

    selectedFoodName.textContent = "Chosen: " + food.name;
    selectedFoodBox.style.display = "flex";
    updateAmounts();

    if (food.source === "usda") {
        showMealMessage("Choose a serving size and how many servings you ate.", true);

        // Other serving sizes (cup, slice...) are loaded only now, to save USDA requests
        try {
            let data = await getFromServer("/api/foods/usda/" + food.id + "/portions");
            if (data !== null && selectedFood === food && data.portions.length > 0) {
                servingOptions = servingOptions.concat(data.portions);
                fillServingSelect();
            }
        } catch (error) {
            // The 100 g amount can still be used
        }
    } else {
        showMealMessage("These values are locally maintained estimates for " + food.serving + ".", true);
    }
}

servingSelect.onchange = updateAmounts;
quantityInput.oninput = updateAmounts;

/* ---------- Food search ---------- */

function showSearchMessage(text, isSuccess) {
    foodSearchMessage.textContent = text;
    foodSearchMessage.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

// Shows "Searching..." with a small turning circle
function showSearching() {
    foodSearchMessage.textContent = "";
    foodSearchMessage.className = "form-message";
    foodSearchMessage.appendChild(makeElement("span", "", "spinner"));
    foodSearchMessage.appendChild(document.createTextNode("Searching..."));
}

// Unknown nutrition values say "n/a" instead of showing a made-up number
function gramsText(name, value) {
    if (value === null) {
        return name + " n/a";
    }
    return name + " " + value + " g";
}

// One search result card for a food
function makeFoodCard(food) {
    let card = document.createElement("div");
    card.className = "result-card";

    let text = document.createElement("div");
    text.className = "result-text";

    let sourceChip = null;
    if (food.source === "usda") {
        sourceChip = makeElement("span", "USDA", "chip accent");
    } else {
        sourceChip = makeElement("span", "Saved food (estimate)", "chip");
    }
    text.appendChild(sourceChip);

    text.appendChild(makeElement("p", food.name, "result-title"));
    text.appendChild(makeElement("p", food.calories + " kcal per " + food.serving, "result-meta"));

    let chips = document.createElement("div");
    chips.className = "chip-row";
    chips.appendChild(makeElement("span", gramsText("Protein", food.protein), "chip"));
    chips.appendChild(makeElement("span", gramsText("Carbs", food.carbs), "chip"));
    chips.appendChild(makeElement("span", gramsText("Fat", food.fat), "chip"));
    text.appendChild(chips);
    card.appendChild(text);

    let useButton = makeElement("button", "Select", "delete-meal-btn");
    useButton.type = "button";
    useButton.onclick = function () {
        chooseFood(food);
    };
    card.appendChild(useButton);

    return card;
}

async function searchFoods() {
    let term = foodSearchInput.value.trim();
    foodResultsEl.innerHTML = "";

    if (term.length < 2) {
        showSearchMessage("Type at least 2 letters to search.", false);
        return;
    }

    showSearching();

    try {
        let data = await getFromServer("/api/foods/search?term=" + encodeURIComponent(term));
        if (data === null) {
            return;
        }

        if (data.foods.length === 0) {
            showSearchMessage("No foods found. You can type the meal and its calories yourself.", false);
            return;
        }

        if (data.usdaStatus === "ok") {
            showSearchMessage("Choose a food to fill in the meal form.", true);
        } else if (data.usdaStatus === "rate_limited") {
            showSearchMessage("The USDA request limit was reached. Showing saved foods only.", false);
        } else if (data.usdaStatus === "bad_key" || data.usdaStatus === "no_key") {
            showSearchMessage("The USDA key is missing or not valid. Showing saved foods only.", false);
        } else {
            showSearchMessage("The USDA food list is not available. Showing saved foods only.", false);
        }

        for (let i = 0; i < data.foods.length; i++) {
            foodResultsEl.appendChild(makeFoodCard(data.foods[i]));
        }
    } catch (error) {
        showSearchMessage("Could not search for foods. Please try again.", false);
    }
}

document.getElementById("food-search-btn").onclick = searchFoods;

// Pressing Enter in the search box searches instead of adding the meal
foodSearchInput.onkeydown = function (event) {
    if (event.key === "Enter") {
        event.preventDefault();
        searchFoods();
    }
};

