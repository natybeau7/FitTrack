const workoutPlans = {
    "beginner": {
        title: "Beginner Full Body",
        description: "A simple workout plan to help beginners build strength and fitness.",
        schedule: "3 Days Per Week",
        exercises: [
            {
                name: "Push-ups",
                detail1: "Sets: 3",
                detail2: "Repetitions: 10",
                instructions: "Keep your body straight and lower your chest toward the floor."
            },
            {
                name: "Squats",
                detail1: "Sets: 3",
                detail2: "Repetitions: 12",
                instructions: "Keep your feet shoulder-width apart and bend your knees."
            },
            {
                name: "Plank",
                detail1: "Sets: 3",
                detail2: "Duration: 30 seconds",
                instructions: "Keep your body straight and engage your core."
            },
            {
                name: "Jumping Jacks",
                detail1: "Sets: 3",
                detail2: "Repetitions: 20",
                instructions: "Jump while spreading your legs and raising your arms."
            }
        ]
    },
    "weight-loss": {
        title: "Weight Loss",
        description: "A workout plan designed to help burn calories and improve endurance.",
        schedule: "5 Days Per Week",
        exercises: [
            {
                name: "Burpees",
                detail1: "Sets: 3",
                detail2: "Repetitions: 12",
                instructions: "Drop into a squat, kick your feet back, return, and jump up."
            },
            {
                name: "Mountain Climbers",
                detail1: "Sets: 3",
                detail2: "Duration: 40 seconds",
                instructions: "Hold a plank position and drive your knees toward your chest alternately."
            },
            {
                name: "High Knees",
                detail1: "Sets: 4",
                detail2: "Duration: 30 seconds",
                instructions: "Run in place while lifting your knees as high as possible."
            },
            {
                name: "Lunges",
                detail1: "Sets: 3",
                detail2: "Repetitions: 12 each leg",
                instructions: "Step forward and lower your hips until both knees are bent at 90 degrees."
            }
        ]
    },
    "muscle-building": {
        title: "Muscle Building",
        description: "Focus on strength training and muscle development.",
        schedule: "4 Days Per Week",
        exercises: [
            {
                name: "Diamond Push-ups",
                detail1: "Sets: 4",
                detail2: "Repetitions: 10",
                instructions: "Place hands close together under your chest and lower slowly."
            },
            {
                name: "Bulgarian Split Squats",
                detail1: "Sets: 4",
                detail2: "Repetitions: 10 each leg",
                instructions: "Rest your back foot on a bench and lower into a single-leg squat."
            },
            {
                name: "Pike Push-ups",
                detail1: "Sets: 3",
                detail2: "Repetitions: 10",
                instructions: "Form an inverted V with your body and lower your head toward the floor."
            },
            {
                name: "Glute Bridges",
                detail1: "Sets: 4",
                detail2: "Repetitions: 15",
                instructions: "Lie on your back with knees bent and lift your hips upward."
            }
        ]
    },
    "cardio-endurance": {
        title: "Cardio & Endurance",
        description: "Improve your stamina, cardiovascular health, and endurance.",
        schedule: "5 Days Per Week",
        exercises: [
            {
                name: "Jump Rope",
                detail1: "Sets: 4",
                detail2: "Duration: 60 seconds",
                instructions: "Keep a steady pace with light jumps on the balls of your feet."
            },
            {
                name: "Squat Jumps",
                detail1: "Sets: 3",
                detail2: "Repetitions: 15",
                instructions: "Lower into a squat and explode upward into a jump."
            },
            {
                name: "Skater Jumps",
                detail1: "Sets: 3",
                detail2: "Duration: 45 seconds",
                instructions: "Leap side to side from one foot to the other."
            },
            {
                name: "Plank Jacks",
                detail1: "Sets: 3",
                detail2: "Duration: 30 seconds",
                instructions: "In a plank position, jump your feet out and back together."
            }
        ]
    }
};

let currentPlanKey = "beginner";

function loadWorkoutDetails() {
    let params = new URLSearchParams(window.location.search);
    let planFromUrl = params.get("plan");

    if (!planFromUrl && window.location.hash) {
        planFromUrl = window.location.hash.replace("#", "");
    }

    if (planFromUrl && workoutPlans[planFromUrl]) {
        currentPlanKey = planFromUrl;
    }

    let plan = workoutPlans[currentPlanKey];

    document.getElementById("workout-title").textContent = plan.title;
    document.getElementById("workout-description").textContent = plan.description;
    document.getElementById("workout-schedule").textContent = plan.schedule;

    let exerciseListEl = document.getElementById("exercise-list");
    exerciseListEl.innerHTML = "";

    for (let i = 0; i < plan.exercises.length; i++) {
        let ex = plan.exercises[i];
        let card = document.createElement("div");
        card.className = "exercise-card";
        card.innerHTML =
            "<h3>" + ex.name + "</h3>" +
            "<p>" + ex.detail1 + "</p>" +
            "<p>" + ex.detail2 + "</p>" +
            "<p>Instructions: " + ex.instructions + "</p>";
        exerciseListEl.appendChild(card);
    }
}

function completeWorkout() {
    let plan = workoutPlans[currentPlanKey];
    let count = Number(localStorage.getItem("fittrack_workouts_completed")) || 0;
    count = count + 1;
    localStorage.setItem("fittrack_workouts_completed", String(count));

    if (typeof addRecentActivity === "function") {
        addRecentActivity("Completed Workout", plan.title + " (" + plan.schedule + ")");
    }

    let msgEl = document.getElementById("workout-message");
    msgEl.textContent = "Workout completed! Total workouts logged: " + count;
    msgEl.className = "form-message success-message";
}

loadWorkoutDetails();
