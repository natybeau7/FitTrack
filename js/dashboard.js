function loadDashboard() {
    // 1. Personalize welcome if user exists
    let savedUser = localStorage.getItem("fittrack_user");
    let isLoggedIn = localStorage.getItem("fittrack_logged_in");
    if (savedUser && isLoggedIn === "true") {
        let user = JSON.parse(savedUser);
        if (user.fullname) {
            document.getElementById("dash-welcome").textContent = "Welcome to FitTrack, " + user.fullname;
        }
    }

    // 2. Workouts completed
    let workoutsCount = Number(localStorage.getItem("fittrack_workouts_completed")) || 0;
    document.getElementById("dash-workouts").textContent = String(workoutsCount);

    // 3. Current weight from progress records
    let savedWeights = localStorage.getItem("fittrack_weights");
    if (savedWeights) {
        let weights = JSON.parse(savedWeights);
        if (weights.length > 0) {
            document.getElementById("dash-weight").textContent = Number(weights[0].weight).toFixed(1) + " kg";
        }
    }

    // 4. BMI from BMI calculator
    let savedBMI = localStorage.getItem("fittrack_bmi");
    if (savedBMI) {
        let bmiData = JSON.parse(savedBMI);
        document.getElementById("dash-bmi").textContent = bmiData.value + " (" + bmiData.category + ")";
    }

    // 5. Daily calories from nutrition meals
    let savedMeals = localStorage.getItem("fittrack_meals");
    let totalCalories = 0;
    if (savedMeals) {
        let meals = JSON.parse(savedMeals);
        for (let i = 0; i < meals.length; i++) {
            totalCalories += meals[i].calories;
        }
    }
    document.getElementById("dash-calories").textContent = totalCalories + " kcal";

    // 6. Recent activity
    let savedActivity = localStorage.getItem("fittrack_activity");
    let activityListEl = document.getElementById("recent-activity-list");

    if (savedActivity) {
        let activities = JSON.parse(savedActivity);
        if (activities.length > 0) {
            activityListEl.innerHTML = "";
            for (let i = 0; i < activities.length; i++) {
                let item = activities[i];
                let card = document.createElement("div");
                card.className = "activity-card";
                card.style.marginBottom = "12px";
                card.innerHTML =
                    "<h3>" + item.title + "</h3>" +
                    "<p>" + item.description + " — " + item.date + "</p>";
                activityListEl.appendChild(card);
            }
        }
    }
}

loadDashboard();
