const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const authMessage = document.getElementById("auth-message");

function showAuthMessage(text, isSuccess) {
    authMessage.textContent = text;
    authMessage.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

function isValidEmail(email) {
    return email.indexOf("@") > 0 && email.indexOf(".", email.indexOf("@")) > 0;
}

if (registerForm) {
    registerForm.onsubmit = function () {
        let fullname = document.getElementById("fullname").value.trim();
        let email = document.getElementById("email").value.trim();
        let heightValue = document.getElementById("height").value.trim();
        let height = Number(heightValue);
        let password = document.getElementById("password").value;
        let confirmPassword = document.getElementById("confirm-password").value;

        if (fullname === "" || email === "" || heightValue === "" || password === "" || confirmPassword === "") {
            showAuthMessage("Please fill in all required fields.", false);
            return false;
        }

        if (!isValidEmail(email)) {
            showAuthMessage("Please enter a valid email address.", false);
            return false;
        }

        if (isNaN(height) || height < 50 || height > 300) {
            showAuthMessage("Please enter a valid height in centimeters (50 - 300).", false);
            return false;
        }

        if (password.length < 8) {
            showAuthMessage("Password must be at least 8 characters long.", false);
            return false;
        }

        if (password !== confirmPassword) {
            showAuthMessage("Passwords do not match.", false);
            return false;
        }

        let user = {
            fullname: fullname,
            email: email,
            height: height,
            password: password
        };

        localStorage.setItem("fittrack_user", JSON.stringify(user));
        showAuthMessage("Account created successfully! Redirecting to login...", true);

        setTimeout(function () {
            window.location.href = "login.html";
        }, 1000);

        return false;
    };
}

if (loginForm) {
    loginForm.onsubmit = function () {
        let email = document.getElementById("email").value.trim();
        let password = document.getElementById("password").value;

        if (email === "" || password === "") {
            showAuthMessage("Please enter both email and password.", false);
            return false;
        }

        if (!isValidEmail(email)) {
            showAuthMessage("Please enter a valid email address.", false);
            return false;
        }

        if (password.length < 8) {
            showAuthMessage("Password must be at least 8 characters long.", false);
            return false;
        }

        let savedUser = localStorage.getItem("fittrack_user");
        if (savedUser) {
            let user = JSON.parse(savedUser);
            if (user.email === email && user.password === password) {
                localStorage.setItem("fittrack_logged_in", "true");
                showAuthMessage("Login successful! Redirecting to dashboard...", true);
                setTimeout(function () {
                    window.location.href = "dashboard.html";
                }, 800);
                return false;
            } else {
                showAuthMessage("Incorrect email or password.", false);
                return false;
            }
        } else {
            showAuthMessage("No account found. Please create an account first.", false);
            return false;
        }
    };
}
