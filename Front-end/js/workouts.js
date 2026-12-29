let currentPlan = null;

function showWorkoutMessage(text, isSuccess) {
    let msgEl = document.getElementById("workout-message");
    msgEl.textContent = text;
    msgEl.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

function showPlanNotFound(text) {
    document.getElementById("workout-title").textContent = "Workout Plan";
    document.getElementById("workout-description").textContent = text;
    document.getElementById("workout-schedule").textContent = "";
    document.getElementById("exercise-list").innerHTML = "";
    document.querySelector(".complete-workout").style.display = "none";
}

function addLine(card, text) {
    let p = document.createElement("p");
    p.textContent = text;
    card.appendChild(p);
}

function addChip(parent, text, className) {
    let chip = document.createElement("span");
    chip.className = className;
    chip.textContent = text;
    parent.appendChild(chip);
}

async function loadWorkoutDetails() {
    let params = new URLSearchParams(window.location.search);
    let planId = params.get("plan");

    try {
        let response = await fetch("/api/plans/" + encodeURIComponent(planId));

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }
        if (!response.ok) {
            showPlanNotFound("This workout plan could not be found. Go back and choose a plan.");
            return;
        }

        currentPlan = await response.json();
    } catch (error) {
        showPlanNotFound("Could not reach the server. Please try again.");
        return;
    }

    document.getElementById("workout-title").textContent = currentPlan.name;
    document.getElementById("workout-description").textContent = currentPlan.description;
    document.getElementById("workout-schedule").textContent =
        currentPlan.daysPerWeek + (currentPlan.daysPerWeek === 1 ? " Day" : " Days") + " Per Week";

    let exerciseListEl = document.getElementById("exercise-list");
    exerciseListEl.innerHTML = "";

    for (let i = 0; i < currentPlan.exercises.length; i++) {
        let ex = currentPlan.exercises[i];
        let card = document.createElement("div");
        card.className = "exercise-card";

        let top = document.createElement("div");
        top.className = "exercise-card-top";
        let number = document.createElement("span");
        number.className = "exercise-number";
        number.textContent = String(i + 1);
        top.appendChild(number);
        let title = document.createElement("h3");
        title.textContent = ex.name;
        top.appendChild(title);
        card.appendChild(top);

        let chips = document.createElement("div");
        chips.className = "chip-row";
        addChip(chips, ex.sets + (ex.sets === 1 ? " set" : " sets"), "chip accent");
        addChip(chips, ex.repsOrDuration, "chip accent");
        addChip(chips, ex.muscleGroup, "chip");
        addChip(chips, ex.equipment, "chip");
        card.appendChild(chips);

        if (ex.image) {
            let picture = document.createElement("img");
            picture.className = "exercise-gif";
            picture.src = ex.image;
            picture.alt = "Demonstration of " + ex.name;
            picture.loading = "lazy";
            picture.onerror = function () {
                picture.remove();
            };
            card.appendChild(picture);
        }

        addLine(card, ex.instructions);

        exerciseListEl.appendChild(card);
    }
}

async function completeWorkout() {
    if (currentPlan === null) {
        return;
    }

    let button = document.querySelector(".complete-workout");
    button.disabled = true;

    try {
        let response = await fetch("/api/workout-logs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ planId: currentPlan.id })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        let result = await response.json();
        if (!response.ok) {
            showWorkoutMessage(result.message, false);
            return;
        }

        showWorkoutMessage("Workout completed! Total workouts logged: " + result.totalWorkouts, true);
    } catch (error) {
        showWorkoutMessage("Could not reach the server. Please try again.", false);
    } finally {
        button.disabled = false;
    }
}

loadWorkoutDetails();
