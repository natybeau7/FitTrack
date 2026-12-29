const planForm = document.getElementById("plan-form");
const planMessage = document.getElementById("plan-message");
const savePlanButton = document.getElementById("save-plan-btn");
const searchInput = document.getElementById("exercise-search");
const searchMessage = document.getElementById("search-message");
const searchResultsEl = document.getElementById("search-results");
const planExerciseListEl = document.getElementById("plan-exercise-list");

// The exercises the user has added to the plan they are building
let newPlanExercises = [];

function showMessage(element, text, isSuccess) {
    element.textContent = text;
    element.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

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

function addExerciseToPlan(exercise) {
    if (newPlanExercises.length >= 20) {
        showMessage(planMessage, "A plan can have up to 20 exercises.", false);
        return;
    }

    newPlanExercises.push({
        name: exercise.name,
        muscleGroup: exercise.muscleGroup,
        equipment: exercise.equipment,
        instructions: exercise.instructions,
        source: exercise.source,
        image: exercise.image,
        sets: 3,
        repsOrDuration: "Repetitions: 10"
    });
    showMessage(planMessage, "", true);
    renderPlanExercises();
}

// Saves what the user typed in the sets and repetitions boxes before the list is drawn again
function saveTypedValues() {
    let setsBoxes = planExerciseListEl.querySelectorAll(".sets-box");
    let repsBoxes = planExerciseListEl.querySelectorAll(".reps-box");
    for (let i = 0; i < newPlanExercises.length; i++) {
        if (setsBoxes[i]) {
            newPlanExercises[i].sets = setsBoxes[i].value;
            newPlanExercises[i].repsOrDuration = repsBoxes[i].value;
        }
    }
}

function renderPlanExercises() {
    planExerciseListEl.innerHTML = "";

    if (newPlanExercises.length === 0) {
        let empty = document.createElement("div");
        empty.className = "empty-state";
        empty.appendChild(makeElement("h3", "No exercises yet"));
        empty.appendChild(makeElement("p", "Search for an exercise or add your own."));
        planExerciseListEl.appendChild(empty);
        return;
    }

    for (let i = 0; i < newPlanExercises.length; i++) {
        let exercise = newPlanExercises[i];

        let card = document.createElement("div");
        card.className = "result-card plan-exercise";

        let text = document.createElement("div");
        text.className = "result-text";
        text.appendChild(makeElement("p", exercise.name, "result-title"));
        text.appendChild(makeElement("p", exercise.muscleGroup + " | " + exercise.equipment, "result-meta"));
        card.appendChild(text);

        let setsBox = document.createElement("input");
        setsBox.type = "number";
        setsBox.className = "sets-box";
        setsBox.min = "1";
        setsBox.max = "20";
        setsBox.value = exercise.sets;
        setsBox.title = "Sets";
        setsBox.setAttribute("aria-label", "Sets for " + exercise.name);
        card.appendChild(setsBox);

        let repsBox = document.createElement("input");
        repsBox.type = "text";
        repsBox.className = "reps-box";
        repsBox.maxLength = 60;
        repsBox.value = exercise.repsOrDuration;
        repsBox.title = "Repetitions or duration";
        repsBox.setAttribute("aria-label", "Repetitions for " + exercise.name);
        card.appendChild(repsBox);

        let removeButton = makeElement("button", "Remove", "delete-meal-btn");
        removeButton.type = "button";
        removeButton.onclick = function () {
            saveTypedValues();
            newPlanExercises.splice(i, 1);
            renderPlanExercises();
        };
        card.appendChild(removeButton);

        planExerciseListEl.appendChild(card);
    }
}

// Tells the user why WorkoutX was not used
function explainWorkoutXProblem(status) {
    if (status === "no_match") {
        return "(WorkoutX has no exercise with this name.)";
    }
    if (status === "no_key") {
        return "(No WorkoutX key is set up.)";
    }
    if (status === "bad_key") {
        return "(The WorkoutX key is not valid.)";
    }
    if (status === "rate_limited") {
        return "(The WorkoutX request limit was reached.)";
    }
    return "(WorkoutX is not available right now.)";
}

// One search result card for an exercise (the picture is only shown when the exercise has one)
function makeExerciseCard(exercise, resultSource) {
    let card = document.createElement("div");
    card.className = "result-card";

    if (exercise.image) {
        let picture = document.createElement("img");
        picture.className = "result-thumb";
        picture.src = exercise.image;
        picture.alt = "Demonstration of " + exercise.name;
        picture.loading = "lazy";
        picture.onerror = function () {
            picture.remove();
        };
        card.appendChild(picture);
    }

    let text = document.createElement("div");
    text.className = "result-text";
    text.appendChild(makeElement("p", exercise.name, "result-title"));

    let chips = document.createElement("div");
    chips.className = "chip-row";
    chips.appendChild(makeElement("span", exercise.muscleGroup, "chip accent"));
    chips.appendChild(makeElement("span", exercise.equipment, "chip"));
    if (exercise.difficulty) {
        chips.appendChild(makeElement("span", exercise.difficulty, "chip"));
    }
    text.appendChild(chips);

    if (exercise.instructions && exercise.instructions !== "No instructions available.") {
        let shortText = exercise.instructions.slice(0, 120);
        if (exercise.instructions.length > 120) {
            shortText = shortText + "...";
        }
        text.appendChild(makeElement("p", shortText, "result-meta"));
    }
    card.appendChild(text);

    let addButton = makeElement("button", "Add", "delete-meal-btn");
    addButton.type = "button";
    addButton.onclick = function () {
        saveTypedValues();
        if (resultSource === "local") {
            exercise.source = "custom";
        } else {
            exercise.source = resultSource;
        }
        addExerciseToPlan(exercise);
    };
    card.appendChild(addButton);

    return card;
}

async function searchExercises() {
    let term = searchInput.value.trim();
    searchResultsEl.innerHTML = "";

    if (term.length < 2) {
        showMessage(searchMessage, "Type at least 2 letters to search.", false);
        return;
    }

    searchMessage.textContent = "";
    searchMessage.className = "form-message";
    searchMessage.appendChild(makeElement("span", "", "spinner"));
    searchMessage.appendChild(document.createTextNode("Searching... (the first search can take a few seconds)"));

    try {
        let data = await getFromServer("/api/exercises/search?term=" + encodeURIComponent(term));
        if (data === null) {
            return;
        }

        if (data.exercises.length === 0) {
            showMessage(searchMessage, "No exercises found. You can add your own below.", false);
            return;
        }

        if (data.source === "workoutx") {
            showMessage(searchMessage, "Found " + data.exercises.length + " exercises (from WorkoutX).", true);
        } else if (data.source === "wger") {
            showMessage(searchMessage, "Found " + data.exercises.length + " exercises (from wger.de). " + explainWorkoutXProblem(data.apiStatus), true);
        } else {
            showMessage(searchMessage, "The online exercise lists are not available. Showing saved exercises.", false);
        }

        for (let i = 0; i < data.exercises.length; i++) {
            searchResultsEl.appendChild(makeExerciseCard(data.exercises[i], data.source));
        }
    } catch (error) {
        showMessage(searchMessage, "Could not search for exercises. Please try again.", false);
    }
}

function addManualExercise() {
    let nameInput = document.getElementById("manual-name");
    let name = nameInput.value.trim();

    if (name === "") {
        showMessage(planMessage, "Please type the exercise name.", false);
        return;
    }

    saveTypedValues();
    addExerciseToPlan({
        name: name,
        muscleGroup: "Other",
        equipment: "None",
        instructions: "No instructions added.",
        source: "custom"
    });
    nameInput.value = "";
}

async function savePlan() {
    saveTypedValues();

    let name = document.getElementById("plan-name").value.trim();
    let description = document.getElementById("plan-description").value.trim();
    let daysPerWeek = Number(document.getElementById("plan-days").value);

    if (name === "") {
        showMessage(planMessage, "Please enter a plan name.", false);
        return;
    }
    if (!Number.isInteger(daysPerWeek) || daysPerWeek < 1 || daysPerWeek > 7) {
        showMessage(planMessage, "Days per week must be from 1 to 7.", false);
        return;
    }
    if (newPlanExercises.length === 0) {
        showMessage(planMessage, "Please add at least one exercise.", false);
        return;
    }

    savePlanButton.disabled = true;

    try {
        let response = await fetch("/api/plans", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: name,
                description: description,
                daysPerWeek: daysPerWeek,
                exercises: newPlanExercises
            })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        let result = await response.json();
        if (!response.ok) {
            showMessage(planMessage, result.message, false);
            savePlanButton.disabled = false;
            return;
        }

        // The button stays disabled so the plan cannot be saved twice
        showMessage(planMessage, "Custom plan saved! Taking you back to your workouts...", true);
        setTimeout(function () {
            window.location.href = "workouts.html";
        }, 1200);
    } catch (error) {
        showMessage(planMessage, "Could not reach the server. Please try again.", false);
        savePlanButton.disabled = false;
    }
}

planForm.onsubmit = function () {
    savePlan();
    return false;
};

document.getElementById("exercise-search-btn").onclick = searchExercises;
document.getElementById("manual-add-btn").onclick = addManualExercise;

// Pressing Enter in the search box searches instead of saving the plan
searchInput.onkeydown = function (event) {
    if (event.key === "Enter") {
        event.preventDefault();
        searchExercises();
    }
};
document.getElementById("manual-name").onkeydown = function (event) {
    if (event.key === "Enter") {
        event.preventDefault();
        addManualExercise();
    }
};

renderPlanExercises();
