const themeSelect = document.getElementById("theme-select");
const notificationsCheckbox = document.getElementById("notifications");
const settingsMessage = document.getElementById("settings-message");

function loadProfileAndSettings() {
    // Load user info if registered
    let savedUser = localStorage.getItem("fittrack_user");
    if (savedUser) {
        let user = JSON.parse(savedUser);
        if (user.fullname) {
            document.getElementById("profile-name").textContent = user.fullname;
        }
        if (user.email) {
            document.getElementById("profile-email").textContent = user.email;
        }
        if (user.height) {
            document.getElementById("profile-height").textContent = user.height + " cm";
        }
    }

    // Load saved theme
    let savedTheme = localStorage.getItem("fittrack_theme");
    if (savedTheme === "light") {
        themeSelect.value = "light";
    } else {
        themeSelect.value = "dark";
    }

    // Load notification preference
    let savedNotif = localStorage.getItem("fittrack_notifications");
    if (savedNotif === "true") {
        notificationsCheckbox.checked = true;
    } else {
        notificationsCheckbox.checked = false;
    }
}

function changeTheme() {
    let selected = themeSelect.value;
    localStorage.setItem("fittrack_theme", selected);

    if (typeof applySavedTheme === "function") {
        applySavedTheme();
    }

    settingsMessage.textContent = "Theme updated to " + (selected === "light" ? "Light Mode" : "Dark Mode") + ".";
    settingsMessage.className = "form-message success-message";
}

function toggleNotifications() {
    let enabled = notificationsCheckbox.checked;
    localStorage.setItem("fittrack_notifications", enabled ? "true" : "false");

    settingsMessage.textContent = enabled ? "Reminders enabled." : "Reminders disabled.";
    settingsMessage.className = "form-message success-message";
}

function logoutUser() {
    localStorage.setItem("fittrack_logged_in", "false");
}

loadProfileAndSettings();
