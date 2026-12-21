// Apply saved theme across all FitTrack pages
function applySavedTheme() {
    let savedTheme = localStorage.getItem("fittrack_theme");
    if (savedTheme === "light") {
        document.body.classList.add("light-mode");
    } else {
        document.body.classList.remove("light-mode");
    }
    updateThemeToggleIcons();
}

function updateThemeToggleIcons() {
    let isLight = document.body.classList.contains("light-mode");
    let toggles = document.querySelectorAll("[data-theme-toggle]");
    for (let i = 0; i < toggles.length; i++) {
        toggles[i].textContent = isLight ? "🌙" : "☀️";
        toggles[i].setAttribute("aria-label", isLight ? "Switch to Dark Mode" : "Switch to Light Mode");
        toggles[i].setAttribute("title", isLight ? "Switch to Dark Mode" : "Switch to Light Mode");
    }
}

function toggleGlobalTheme() {
    let isLight = document.body.classList.contains("light-mode");
    let nextTheme = isLight ? "dark" : "light";
    localStorage.setItem("fittrack_theme", nextTheme);
    applySavedTheme();

    let themeSelect = document.getElementById("theme-select");
    if (themeSelect) {
        themeSelect.value = nextTheme;
    }
}

// Initialize header theme toggle and mobile navigation drawer
function initShellControls() {
    let toggles = document.querySelectorAll("[data-theme-toggle]");
    for (let i = 0; i < toggles.length; i++) {
        toggles[i].addEventListener("click", toggleGlobalTheme);
    }

    let mobileBtn = document.getElementById("mobile-menu-btn");
    let mobileDrawer = document.getElementById("mobile-nav-drawer");
    if (mobileBtn && mobileDrawer) {
        mobileBtn.addEventListener("click", function () {
            let isOpen = mobileDrawer.classList.toggle("open");
            mobileBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
        });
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
initShellControls();
