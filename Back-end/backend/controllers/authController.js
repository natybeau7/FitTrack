const bcrypt = require("bcrypt");
const crypto = require("crypto");
const database = require("../config/database");
const emailService = require("../services/emailService");

function isValidEmail(email) {
    return email.indexOf("@") > 0 && email.indexOf(".", email.indexOf("@")) > 0;
}

async function register(req, res) {
    try {
        const fullName = String(req.body.fullname || "").trim();
        const email = String(req.body.email || "").trim().toLowerCase();
        const height = Number(req.body.height);
        const password = String(req.body.password || "");

        if (fullName === "" || email === "" || password === "") {
            return res.status(400).json({ message: "Please fill in all required fields." });
        }
        if (fullName.length > 100 || email.length > 150) {
            return res.status(400).json({ message: "Name or email is too long." });
        }
        if (!isValidEmail(email)) {
            return res.status(400).json({ message: "Please enter a valid email address." });
        }
        if (isNaN(height) || height < 50 || height > 300) {
            return res.status(400).json({ message: "Please enter a valid height in centimeters (50 - 300)." });
        }
        if (password.length < 8) {
            return res.status(400).json({ message: "Password must be at least 8 characters long." });
        }
        if (password.length > 72) {
            return res.status(400).json({ message: "Password must be 72 characters or fewer." });
        }

        const db = database.getPool();

        const [existing] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
        if (existing.length > 0) {
            return res.status(409).json({ message: "An account with this email already exists." });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const [result] = await db.query(
            "INSERT INTO users (full_name, email, password_hash, height_cm) VALUES (?, ?, ?, ?)",
            [fullName, email, passwordHash, height]
        );

        // Every new user gets a row of default settings
        await db.query("INSERT INTO user_settings (user_id) VALUES (?)", [result.insertId]);

        res.status(201).json({ message: "Account created successfully!" });
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: "Something went wrong. Please try again." });
    }
}

async function login(req, res) {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");

        if (email === "" || password === "") {
            return res.status(400).json({ message: "Please enter both email and password." });
        }

        const db = database.getPool();
        const [users] = await db.query("SELECT id, password_hash FROM users WHERE email = ?", [email]);

        // The same message is used for a wrong email and a wrong password
        if (users.length === 0) {
            return res.status(401).json({ message: "Incorrect email or password." });
        }

        const passwordIsCorrect = await bcrypt.compare(password, users[0].password_hash);
        if (!passwordIsCorrect) {
            return res.status(401).json({ message: "Incorrect email or password." });
        }

        // A new session id is created at login for safety
        const userId = users[0].id;
        req.session.regenerate(function (error) {
            if (error) {
                console.log(error);
                return res.status(500).json({ message: "Something went wrong. Please try again." });
            }
            req.session.userId = userId;
            res.json({ message: "Login successful!" });
        });
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: "Something went wrong. Please try again." });
    }
}

function logout(req, res) {
    req.session.destroy(function () {
        res.clearCookie("connect.sid");
        res.json({ message: "Logged out." });
    });
}

// Returns the logged-in user's basic information
async function getCurrentUser(req, res) {
    try {
        const db = database.getPool();
        const [users] = await db.query(
            "SELECT id, full_name, email, height_cm FROM users WHERE id = ?",
            [req.session.userId]
        );

        if (users.length === 0) {
            return res.status(401).json({ message: "Please log in first." });
        }

        res.json({
            id: users[0].id,
            fullName: users[0].full_name,
            email: users[0].email,
            heightCm: Number(users[0].height_cm)
        });
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: "Something went wrong. Please try again." });
    }
}

// ----- Forgot password (code sent by email) -----

// Returns an error message if the new password is not allowed, or "" if it is fine
function checkNewPassword(password) {
    if (password.length < 8) {
        return "Password must be at least 8 characters long.";
    }
    if (password.length > 72) {
        return "Password must be 72 characters or fewer.";
    }
    return "";
}

// Checks the code the user typed. Returns "" if it is correct, or an error message.
async function checkResetCode(db, email, code) {
    const [rows] = await db.query(
        "SELECT id, code_hash, attempts FROM password_resets WHERE email = ? AND expires_at > NOW() ORDER BY id DESC LIMIT 1",
        [email]
    );
    if (rows.length === 0) {
        return "This code is wrong or has expired. Please ask for a new one.";
    }

    // After 5 wrong tries the code is deleted
    if (rows[0].attempts >= 5) {
        await db.query("DELETE FROM password_resets WHERE email = ?", [email]);
        return "Too many wrong tries. Please ask for a new code.";
    }

    const codeIsCorrect = await bcrypt.compare(code, rows[0].code_hash);
    if (!codeIsCorrect) {
        await db.query("UPDATE password_resets SET attempts = attempts + 1 WHERE id = ?", [rows[0].id]);
        return "This code is wrong or has expired. Please ask for a new one.";
    }

    return "";
}

// Step 1: the user types an email and we send a 6-digit code
async function forgotPassword(req, res) {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();
        if (!isValidEmail(email)) {
            return res.status(400).json({ message: "Please enter a valid email address." });
        }

        const db = database.getPool();
        const sameAnswer = { message: "If this email has an account, a 6-digit code was sent to it." };

        const [users] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
        if (users.length === 0) {
            // The answer is the same, so nobody can find out which emails have an account
            return res.json(sameAnswer);
        }

        // One code per minute only
        const [recent] = await db.query(
            "SELECT id FROM password_resets WHERE email = ? AND created_at > DATE_SUB(NOW(), INTERVAL 60 SECOND)",
            [email]
        );
        if (recent.length > 0) {
            return res.status(429).json({ message: "Please wait a minute before asking for another code." });
        }

        const code = String(crypto.randomInt(100000, 1000000));
        const codeHash = await bcrypt.hash(code, 10);

        await db.query("DELETE FROM password_resets WHERE email = ?", [email]);
        await db.query(
            "INSERT INTO password_resets (email, code_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE))",
            [email, codeHash]
        );

        try {
            await emailService.sendResetCode(email, code);
        } catch (error) {
            console.log("Could not send the email: " + error.message);
            await db.query("DELETE FROM password_resets WHERE email = ?", [email]);
            return res.status(500).json({ message: "Could not send the email. Please try again later." });
        }

        res.json(sameAnswer);
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: "Something went wrong. Please try again." });
    }
}

// Step 2: the user types the code. Nothing is changed yet, we only check it.
async function verifyResetCode(req, res) {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();
        const code = String(req.body.code || "").trim();

        if (email === "" || code === "") {
            return res.status(400).json({ message: "Please enter the code from your email." });
        }

        const db = database.getPool();
        const problem = await checkResetCode(db, email, code);
        if (problem !== "") {
            return res.status(400).json({ message: problem });
        }

        res.json({ message: "Code is correct." });
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: "Something went wrong. Please try again." });
    }
}

// Step 3: the code is checked again, then the new password is saved
async function resetPassword(req, res) {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();
        const code = String(req.body.code || "").trim();
        const newPassword = String(req.body.newPassword || "");

        if (email === "" || code === "") {
            return res.status(400).json({ message: "Please enter the code from your email." });
        }
        const passwordProblem = checkNewPassword(newPassword);
        if (passwordProblem !== "") {
            return res.status(400).json({ message: passwordProblem });
        }

        const db = database.getPool();
        const problem = await checkResetCode(db, email, code);
        if (problem !== "") {
            return res.status(400).json({ message: problem });
        }

        const passwordHash = await bcrypt.hash(newPassword, 10);
        await db.query("UPDATE users SET password_hash = ? WHERE email = ?", [passwordHash, email]);

        // The code can be used only once
        await db.query("DELETE FROM password_resets WHERE email = ?", [email]);

        res.json({ message: "Your password was changed. You can log in now." });
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: "Something went wrong. Please try again." });
    }
}

// Used on the Settings page by a logged-in user
async function changePassword(req, res) {
    try {
        const currentPassword = String(req.body.currentPassword || "");
        const newPassword = String(req.body.newPassword || "");

        if (currentPassword === "" || newPassword === "") {
            return res.status(400).json({ message: "Please fill in both password fields." });
        }
        const passwordProblem = checkNewPassword(newPassword);
        if (passwordProblem !== "") {
            return res.status(400).json({ message: passwordProblem });
        }
        if (newPassword === currentPassword) {
            return res.status(400).json({ message: "The new password must be different from the current one." });
        }

        const db = database.getPool();
        const [users] = await db.query("SELECT password_hash FROM users WHERE id = ?", [req.session.userId]);
        if (users.length === 0) {
            return res.status(401).json({ message: "Please log in first." });
        }

        const currentIsCorrect = await bcrypt.compare(currentPassword, users[0].password_hash);
        if (!currentIsCorrect) {
            return res.status(400).json({ message: "Your current password is not correct." });
        }

        const passwordHash = await bcrypt.hash(newPassword, 10);
        await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, req.session.userId]);

        res.json({ message: "Your password was changed." });
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: "Something went wrong. Please try again." });
    }
}

module.exports = {
    register, login, logout, getCurrentUser,
    forgotPassword, verifyResetCode, resetPassword, changePassword
};
