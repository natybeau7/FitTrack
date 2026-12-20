// Apply saved theme across all FitTrack pages
function applySavedTheme() {
    let savedTheme = localStorage.getItem("fittrack_theme");
    if (savedTheme === "light") {
        document.body.classList.add("light-mode");
    } else {
        document.body.classList.remove("light-mode");
    }
}

// Shared helper to save an activity item for the Dashboard
function addRecentActivity(title, description) {
    let activities = [];
    let saved = localStorage.getItem("fittrack_activity");

    if (saved) {
        activities = JSON.parse(saved);
    }

    let today = new Date();
    let dateText = today.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });

    activities.unshift({
        title: title,
        description: description,
        date: dateText
    });

    // Keep only the 5 most recent activities
    if (activities.length > 5) {
        activities = activities.slice(0, 5);
    }

    localStorage.setItem("fittrack_activity", JSON.stringify(activities));
}

applySavedTheme();
