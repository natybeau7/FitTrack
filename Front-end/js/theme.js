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

    saveSettingToServer({ theme: nextTheme });
}

// Saves a setting (for example the theme) in the database of the logged-in user.
// On the public pages there is no logged-in user, so nothing is sent.
async function saveSettingToServer(changes) {
    if (!document.querySelector(".app-shell")) {
        return null;
    }

    try {
        let response = await fetch("/api/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(changes)
        });
        let result = await response.json();
        return { ok: response.ok, message: result.message };
    } catch (error) {
        return { ok: false, message: "Could not reach the server." };
    }
}

// On the private pages the theme saved in the database is used
async function loadSettingsFromServer() {
    if (!document.querySelector(".app-shell")) {
        return;
    }

    try {
        let response = await fetch("/api/settings");
        if (!response.ok) {
            return;
        }
        let settings = await response.json();
        localStorage.setItem("fittrack_theme", settings.theme);
        applySavedTheme();

        let themeSelect = document.getElementById("theme-select");
        if (themeSelect) {
            themeSelect.value = settings.theme;
        }
    } catch (error) {
        // the theme saved in this browser stays in use
    }
}

// Initialize header theme toggle and mobile navigation drawer
function initShellControls() {
    let toggles = document.querySelectorAll("[data-theme-toggle]");
    for (let i = 0; i < toggles.length; i++) {
        toggles[i].addEventListener("click", toggleGlobalTheme);
    }

    initNavDrawer();
}

// The navigation drawer opens from the menu button and closes again from the button,
// the dark area outside the drawer, the Escape key, or any link inside the drawer
function initNavDrawer() {
    let menuBtn = document.getElementById("menu-btn");
    let drawer = document.getElementById("app-sidebar");
    let topbar = document.querySelector(".app-topbar");
    if (!menuBtn || !drawer || !topbar) {
        return;
    }

    let overlay = document.createElement("div");
    overlay.className = "nav-overlay";
    document.body.appendChild(overlay);

    // The drawer starts right under the top bar, so the top bar always stays usable
    function placeDrawer() {
        document.documentElement.style.setProperty("--topbar-height", topbar.offsetHeight + "px");
    }

    function setDrawer(open) {
        placeDrawer();
        drawer.classList.toggle("open", open);
        overlay.classList.toggle("open", open);
        menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }

    menuBtn.addEventListener("click", function () {
        setDrawer(!drawer.classList.contains("open"));
    });
    overlay.addEventListener("click", function () {
        setDrawer(false);
    });
    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            setDrawer(false);
        }
    });
    window.addEventListener("resize", placeDrawer);

    let links = drawer.querySelectorAll("a");
    for (let i = 0; i < links.length; i++) {
        links[i].addEventListener("click", function () {
            setDrawer(false);
        });
    }

    placeDrawer();
}

// Every Logout link on the private pages ends the session on the server
function initLogoutLinks() {
    if (!document.querySelector(".app-shell")) {
        return;
    }

    let links = document.querySelectorAll('a[href="login.html"]');
    for (let i = 0; i < links.length; i++) {
        links[i].addEventListener("click", async function (event) {
            event.preventDefault();
            try {
                await fetch("/api/auth/logout", { method: "POST" });
            } catch (error) {
                // the user still goes to the login page
            }
            window.location.href = "login.html";
        });
    }
}

applySavedTheme();
initShellControls();
initLogoutLinks();
loadSettingsFromServer();
