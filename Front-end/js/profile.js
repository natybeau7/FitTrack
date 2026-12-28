const themeSelect = document.getElementById("theme-select");
const notificationsCheckbox = document.getElementById("notifications");
const calorieGoalInput = document.getElementById("calorie-goal");
const settingsMessage = document.getElementById("settings-message");

const profileForm = document.getElementById("profile-form");
const profileNameInput = document.getElementById("edit-name");
const profileHeightInput = document.getElementById("edit-height");
const profileMessage = document.getElementById("profile-message");

const passwordForm = document.getElementById("password-form");
const passwordMessage = document.getElementById("password-message");

function showPasswordMessage(text, isSuccess) {
    passwordMessage.textContent = text;
    passwordMessage.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

function showSettingsMessage(text, isSuccess) {
    settingsMessage.textContent = text;
    settingsMessage.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

function showProfileMessage(text, isSuccess) {
    profileMessage.textContent = text;
    profileMessage.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

function showProfileInfo(fullName, heightCm) {
    document.getElementById("profile-name").textContent = fullName;
    document.getElementById("profile-heading").textContent = fullName;
    document.getElementById("profile-height").textContent = heightCm + " cm";
}

async function loadProfileAndSettings() {
    try {
        let response = await fetch("/api/profile");
        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }
        let profile = await response.json();

        showProfileInfo(profile.fullName, profile.heightCm);
        document.getElementById("profile-email").textContent = profile.email;

        let since = new Date(profile.memberSince.replace(" ", "T")).toLocaleDateString("en-US", {
            month: "long",
            year: "numeric"
        });
        document.getElementById("profile-since").textContent = since;
        document.getElementById("profile-since-top").textContent = "Member Since " + since;

        profileNameInput.value = profile.fullName;
        profileHeightInput.value = profile.heightCm;

        themeSelect.value = profile.settings.theme;
        notificationsCheckbox.checked = profile.settings.notifications;
        calorieGoalInput.value = profile.settings.dailyCalorieGoal;
    } catch (error) {
        showSettingsMessage("Could not load your profile. Please try again.", false);
    }
}

async function changeTheme() {
    let selected = themeSelect.value;
    localStorage.setItem("fittrack_theme", selected);

    if (typeof applySavedTheme === "function") {
        applySavedTheme();
    }

    let answer = await saveSettingToServer({ theme: selected });
    if (answer !== null && !answer.ok) {
        showSettingsMessage(answer.message, false);
        return;
    }
    showSettingsMessage("Theme updated to " + (selected === "light" ? "Light Mode" : "Dark Mode") + ".", true);
}

async function toggleNotifications() {
    let enabled = notificationsCheckbox.checked;

    let answer = await saveSettingToServer({ notifications: enabled });
    if (answer !== null && !answer.ok) {
        showSettingsMessage(answer.message, false);
        return;
    }
    showSettingsMessage(enabled ? "Reminders enabled." : "Reminders disabled.", true);
}

async function saveCalorieGoal() {
    let goal = Number(calorieGoalInput.value);

    if (!calorieGoalInput.value || !Number.isInteger(goal) || goal < 500 || goal > 10000) {
        showSettingsMessage("The calorie goal must be a whole number from 500 to 10000.", false);
        return;
    }

    let answer = await saveSettingToServer({ dailyCalorieGoal: goal });
    if (answer !== null && !answer.ok) {
        showSettingsMessage(answer.message, false);
        return;
    }
    showSettingsMessage("Daily calorie goal saved: " + goal + " kcal.", true);
}

profileForm.onsubmit = function () {
    let fullName = profileNameInput.value.trim();
    let height = Number(profileHeightInput.value);

    if (fullName === "") {
        showProfileMessage("Please enter your name.", false);
        return false;
    }
    if (!profileHeightInput.value || isNaN(height) || height < 50 || height > 300) {
        showProfileMessage("Please enter a valid height in centimeters (50 - 300).", false);
        return false;
    }

    saveProfile(fullName, height);
    return false;
};

async function saveProfile(fullName, height) {
    try {
        let response = await fetch("/api/profile", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fullName: fullName, heightCm: height })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        let result = await response.json();
        if (!response.ok) {
            showProfileMessage(result.message, false);
            return;
        }

        showProfileInfo(result.fullName, result.heightCm);
        showProfileMessage("Profile updated successfully!", true);
    } catch (error) {
        showProfileMessage("Could not reach the server. Please try again.", false);
    }
}

passwordForm.onsubmit = function () {
    let currentPassword = document.getElementById("current-password").value;
    let newPassword = document.getElementById("new-password").value;
    let confirmPassword = document.getElementById("confirm-password").value;

    if (currentPassword === "" || newPassword === "" || confirmPassword === "") {
        showPasswordMessage("Please fill in all three password fields.", false);
        return false;
    }
    if (newPassword.length < 8) {
        showPasswordMessage("The new password must be at least 8 characters long.", false);
        return false;
    }
    if (newPassword !== confirmPassword) {
        showPasswordMessage("The new passwords do not match.", false);
        return false;
    }

    changePassword(currentPassword, newPassword);
    return false;
};

async function changePassword(currentPassword, newPassword) {
    try {
        let response = await fetch("/api/auth/change-password", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ currentPassword: currentPassword, newPassword: newPassword })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        let result = await response.json();
        if (!response.ok) {
            showPasswordMessage(result.message, false);
            return;
        }

        passwordForm.reset();
        showPasswordMessage(result.message, true);
    } catch (error) {
        showPasswordMessage("Could not reach the server. Please try again.", false);
    }
}

loadProfileAndSettings();
