const database = require("../config/database");

function serverError(res, error) {
    console.log(error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
}

// BMI is calculated every time from height and weight. It is never stored.
function calculateBmi(heightCm, weightKg) {
    const heightInMeters = heightCm / 100;
    const bmi = weightKg / (heightInMeters * heightInMeters);

    let category = "";
    if (bmi < 18.5) {
        category = "Underweight";
    } else if (bmi < 25) {
        category = "Normal weight";
    } else if (bmi < 30) {
        category = "Overweight";
    } else {
        category = "Obesity";
    }

    return { bmi: Number(bmi.toFixed(1)), category: category };
}

// Reads the user's settings. If the row is missing, the default values are used.
async function readSettings(db, userId) {
    const [rows] = await db.query(
        "SELECT theme, notifications, daily_calorie_goal FROM user_settings WHERE user_id = ?",
        [userId]
    );

    if (rows.length === 0) {
        return { theme: "dark", notifications: false, dailyCalorieGoal: 2000 };
    }
    return {
        theme: rows[0].theme,
        notifications: rows[0].notifications === 1,
        dailyCalorieGoal: rows[0].daily_calorie_goal
    };
}

async function getProfile(req, res) {
    try {
        const db = database.getPool();
        const [users] = await db.query(
            "SELECT full_name, email, height_cm, created_at FROM users WHERE id = ?",
            [req.session.userId]
        );
        if (users.length === 0) {
            return res.status(401).json({ message: "Please log in first." });
        }

        const settings = await readSettings(db, req.session.userId);

        res.json({
            fullName: users[0].full_name,
            email: users[0].email,
            heightCm: Number(users[0].height_cm),
            memberSince: users[0].created_at,
            settings: settings
        });
    } catch (error) {
        serverError(res, error);
    }
}

async function updateProfile(req, res) {
    try {
        const fullName = String(req.body.fullName || "").trim();
        const height = Number(req.body.heightCm);

        if (fullName === "" || fullName.length > 100) {
            return res.status(400).json({ message: "Please enter your name (up to 100 characters)." });
        }
        if (req.body.heightCm === undefined || req.body.heightCm === "" || isNaN(height) || height < 50 || height > 300) {
            return res.status(400).json({ message: "Please enter a valid height in centimeters (50 - 300)." });
        }

        const db = database.getPool();
        await db.query(
            "UPDATE users SET full_name = ?, height_cm = ? WHERE id = ?",
            [fullName, Number(height.toFixed(1)), req.session.userId]
        );

        res.json({ message: "Profile updated.", fullName: fullName, heightCm: Number(height.toFixed(1)) });
    } catch (error) {
        serverError(res, error);
    }
}

async function getSettings(req, res) {
    try {
        const db = database.getPool();
        const settings = await readSettings(db, req.session.userId);
        res.json(settings);
    } catch (error) {
        serverError(res, error);
    }
}

// Only the settings that are sent are changed
async function updateSettings(req, res) {
    try {
        const db = database.getPool();
        const settings = await readSettings(db, req.session.userId);

        if (req.body.theme !== undefined) {
            if (req.body.theme !== "dark" && req.body.theme !== "light") {
                return res.status(400).json({ message: "Theme must be dark or light." });
            }
            settings.theme = req.body.theme;
        }

        if (req.body.notifications !== undefined) {
            if (typeof req.body.notifications !== "boolean") {
                return res.status(400).json({ message: "Notifications must be true or false." });
            }
            settings.notifications = req.body.notifications;
        }

        if (req.body.dailyCalorieGoal !== undefined) {
            const goal = Number(req.body.dailyCalorieGoal);
            if (req.body.dailyCalorieGoal === "" || !Number.isInteger(goal) || goal < 500 || goal > 10000) {
                return res.status(400).json({ message: "The calorie goal must be a whole number from 500 to 10000." });
            }
            settings.dailyCalorieGoal = goal;
        }

        await db.query(
            `INSERT INTO user_settings (user_id, theme, notifications, daily_calorie_goal) VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE theme = VALUES(theme), notifications = VALUES(notifications), daily_calorie_goal = VALUES(daily_calorie_goal)`,
            [req.session.userId, settings.theme, settings.notifications, settings.dailyCalorieGoal]
        );

        res.json({ message: "Settings saved.", settings: settings });
    } catch (error) {
        serverError(res, error);
    }
}

// BMI from the saved height and the latest weight record
async function getBmi(req, res) {
    try {
        const db = database.getPool();

        const [users] = await db.query("SELECT height_cm FROM users WHERE id = ?", [req.session.userId]);
        if (users.length === 0) {
            return res.status(401).json({ message: "Please log in first." });
        }
        const heightCm = Number(users[0].height_cm);

        const [weights] = await db.query(
            "SELECT weight_kg FROM weight_records WHERE user_id = ? ORDER BY record_date DESC, id DESC LIMIT 1",
            [req.session.userId]
        );

        if (weights.length === 0) {
            return res.json({ heightCm: heightCm, weightKg: null, bmi: null, category: null });
        }

        const weightKg = Number(weights[0].weight_kg);
        const result = calculateBmi(heightCm, weightKg);
        res.json({ heightCm: heightCm, weightKg: weightKg, bmi: result.bmi, category: result.category });
    } catch (error) {
        serverError(res, error);
    }
}

// BMI for any height and weight the user types in the calculator
function calculateBmiFromInput(req, res) {
    const height = Number(req.body.height);
    const weight = Number(req.body.weight);

    if (!req.body.height || !req.body.weight || isNaN(height) || isNaN(weight)) {
        return res.status(400).json({ message: "Please enter both height and weight." });
    }
    if (height < 50 || height > 300) {
        return res.status(400).json({ message: "Please enter a valid height in centimeters (50 - 300 cm)." });
    }
    if (weight < 20 || weight > 500) {
        return res.status(400).json({ message: "Please enter a valid weight in kilograms (20 - 500 kg)." });
    }

    const result = calculateBmi(height, weight);
    res.json({ bmi: result.bmi, category: result.category });
}

module.exports = {
    calculateBmi,
    getProfile,
    updateProfile,
    getSettings,
    updateSettings,
    getBmi,
    calculateBmiFromInput
};
