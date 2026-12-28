const emailForm = document.getElementById("email-form");
const codeForm = document.getElementById("code-form");
const passwordForm = document.getElementById("password-form");
const stepText = document.getElementById("step-text");
const authMessage = document.getElementById("auth-message");

// These two are kept from step 1 and step 2 so they can be sent again in step 3
let enteredEmail = "";
let enteredCode = "";

function showAuthMessage(text, isSuccess) {
    authMessage.textContent = text;
    authMessage.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

function isValidEmail(email) {
    return email.indexOf("@") > 0 && email.indexOf(".", email.indexOf("@")) > 0;
}

// Sends data to the backend and returns the response and its message
async function sendToServer(url, data) {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    });
    const result = await response.json();
    return { ok: response.ok, message: result.message };
}

// Step 1: send the code to the email
async function sendCode(email) {
    try {
        const answer = await sendToServer("/api/auth/forgot-password", { email: email });
        if (!answer.ok) {
            showAuthMessage(answer.message, false);
            return;
        }

        enteredEmail = email;
        emailForm.style.display = "none";
        codeForm.style.display = "block";
        stepText.textContent = "Type the 6-digit code we sent to " + email + ". It works for 10 minutes.";
        showAuthMessage(answer.message, true);
    } catch (error) {
        showAuthMessage("Could not reach the server. Please try again.", false);
    }
}

// Step 2: check the code
async function verifyCode(code) {
    try {
        const answer = await sendToServer("/api/auth/verify-reset-code", { email: enteredEmail, code: code });
        if (!answer.ok) {
            showAuthMessage(answer.message, false);
            return;
        }

        enteredCode = code;
        codeForm.style.display = "none";
        passwordForm.style.display = "block";
        stepText.textContent = "The code is correct. Choose your new password.";
        showAuthMessage("", true);
    } catch (error) {
        showAuthMessage("Could not reach the server. Please try again.", false);
    }
}

// Step 3: save the new password
async function saveNewPassword(newPassword) {
    try {
        const answer = await sendToServer("/api/auth/reset-password", {
            email: enteredEmail,
            code: enteredCode,
            newPassword: newPassword
        });
        if (!answer.ok) {
            showAuthMessage(answer.message, false);
            return;
        }

        showAuthMessage(answer.message + " Redirecting to login...", true);
        setTimeout(function () {
            window.location.href = "login.html";
        }, 1500);
    } catch (error) {
        showAuthMessage("Could not reach the server. Please try again.", false);
    }
}

emailForm.onsubmit = function () {
    let email = document.getElementById("email").value.trim();

    if (!isValidEmail(email)) {
        showAuthMessage("Please enter a valid email address.", false);
        return false;
    }

    sendCode(email);
    return false;
};

codeForm.onsubmit = function () {
    let code = document.getElementById("code").value.trim();

    if (code.length !== 6 || isNaN(Number(code))) {
        showAuthMessage("The code has 6 numbers.", false);
        return false;
    }

    verifyCode(code);
    return false;
};

passwordForm.onsubmit = function () {
    let newPassword = document.getElementById("new-password").value;
    let confirmPassword = document.getElementById("confirm-password").value;

    if (newPassword.length < 8) {
        showAuthMessage("Password must be at least 8 characters long.", false);
        return false;
    }
    if (newPassword !== confirmPassword) {
        showAuthMessage("Passwords do not match.", false);
        return false;
    }

    saveNewPassword(newPassword);
    return false;
};
