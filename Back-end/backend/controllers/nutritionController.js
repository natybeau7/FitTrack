const database = require("../config/database");
const nutritionService = require("../services/nutritionService");

const mealTypes = ["breakfast", "lunch", "dinner", "snack"];

// Database decimals arrive as text. A missing value stays null.
function toNumberOrNull(value) {
    if (value === null || value === undefined) {
        return null;
    }
    return Number(value);
}

// Checks an optional nutrition number (0 to 2000 grams). Returns null if it was not sent.
function readOptionalGrams(value) {
    if (value === undefined || value === null || value === "") {
        return null;
    }
    const number = Number(value);
    if (isNaN(number) || number < 0 || number > 2000) {
        return NaN;
    }
    return Math.round(number * 10) / 10;
}

function serverError(res, error) {
    console.log(error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
}

// Today's meals, the total calories and the user's daily goal
async function getTodayMeals(req, res) {
    try {
        const db = database.getPool();

        const [rows] = await db.query(
            "SELECT id, name, meal_type, calories, protein, carbs, fat, serving_text, food_source FROM meals WHERE user_id = ? AND meal_date = CURDATE() ORDER BY id",
            [req.session.userId]
        );

        const meals = [];
        let totalCalories = 0;
        const totals = { protein: 0, carbs: 0, fat: 0 };
        for (let i = 0; i < rows.length; i++) {
            meals.push({
                id: rows[i].id,
                name: rows[i].name,
                type: rows[i].meal_type,
                calories: rows[i].calories,
                protein: toNumberOrNull(rows[i].protein),
                carbs: toNumberOrNull(rows[i].carbs),
                fat: toNumberOrNull(rows[i].fat),
                serving: rows[i].serving_text,
                source: rows[i].food_source
            });
            totalCalories += rows[i].calories;

            // Meals without nutrition details are simply not counted in these totals
            totals.protein += Number(rows[i].protein) || 0;
            totals.carbs += Number(rows[i].carbs) || 0;
            totals.fat += Number(rows[i].fat) || 0;
        }

        let dailyGoal = 2000;
        const [settings] = await db.query(
            "SELECT daily_calorie_goal FROM user_settings WHERE user_id = ?",
            [req.session.userId]
        );
        if (settings.length > 0) {
            dailyGoal = settings[0].daily_calorie_goal;
        }

        res.json({
            meals: meals,
            totalCalories: totalCalories,
            totals: {
                protein: Math.round(totals.protein * 10) / 10,
                carbs: Math.round(totals.carbs * 10) / 10,
                fat: Math.round(totals.fat * 10) / 10
            },
            dailyGoal: dailyGoal,
            remaining: dailyGoal - totalCalories
        });
    } catch (error) {
        serverError(res, error);
    }
}

// The meals of the 7 days before today, grouped by day
async function getMealHistory(req, res) {
    try {
        const db = database.getPool();
        const [rows] = await db.query(
            `SELECT id, name, meal_type, calories, meal_date FROM meals
             WHERE user_id = ? AND meal_date < CURDATE() AND meal_date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
             ORDER BY meal_date DESC, id`,
            [req.session.userId]
        );

        const days = [];
        for (let i = 0; i < rows.length; i++) {
            let day = null;
            if (days.length > 0 && days[days.length - 1].date === rows[i].meal_date) {
                day = days[days.length - 1];
            } else {
                day = { date: rows[i].meal_date, totalCalories: 0, meals: [] };
                days.push(day);
            }
            day.totalCalories += rows[i].calories;
            day.meals.push({ name: rows[i].name, type: rows[i].meal_type, calories: rows[i].calories });
        }

        res.json(days);
    } catch (error) {
        serverError(res, error);
    }
}

async function addMeal(req, res) {
    try {
        const name = String(req.body.name || "").trim();
        const type = String(req.body.type || "");
        const calories = Number(req.body.calories);

        if (name === "" || name.length > 100) {
            return res.status(400).json({ message: "Please enter a meal name (up to 100 characters)." });
        }
        if (mealTypes.indexOf(type) === -1) {
            return res.status(400).json({ message: "Please select a meal type." });
        }
        if (req.body.calories === undefined || req.body.calories === "" || isNaN(calories) || calories < 1 || calories > 10000) {
            return res.status(400).json({ message: "Calories must be a number from 1 to 10000." });
        }

        // Optional nutrition details (they come from a USDA or saved food)
        const protein = readOptionalGrams(req.body.protein);
        const carbs = readOptionalGrams(req.body.carbs);
        const fat = readOptionalGrams(req.body.fat);
        if (Number.isNaN(protein) || Number.isNaN(carbs) || Number.isNaN(fat)) {
            return res.status(400).json({ message: "Protein, carbs and fat must be numbers from 0 to 2000." });
        }

        const servingText = String(req.body.serving || "").trim().slice(0, 80);
        let foodSource = String(req.body.foodSource || "manual");
        if (["usda", "local", "manual"].indexOf(foodSource) === -1) {
            foodSource = "manual";
        }

        const db = database.getPool();
        await db.query(
            `INSERT INTO meals (user_id, name, meal_type, calories, protein, carbs, fat, serving_text, food_source, meal_date)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE())`,
            [req.session.userId, name, type, Math.round(calories), protein, carbs, fat, servingText || null, foodSource]
        );

        res.status(201).json({ message: "Meal added successfully!" });
    } catch (error) {
        serverError(res, error);
    }
}

async function deleteMeal(req, res) {
    try {
        const mealId = Number(req.params.id);
        if (!Number.isInteger(mealId)) {
            return res.status(404).json({ message: "Meal not found." });
        }

        const db = database.getPool();
        const [result] = await db.query(
            "DELETE FROM meals WHERE id = ? AND user_id = ?",
            [mealId, req.session.userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Meal not found." });
        }
        res.json({ message: "Meal deleted." });
    } catch (error) {
        serverError(res, error);
    }
}

async function searchFoods(req, res) {
    try {
        const term = String(req.query.term || "").trim();
        if (term.length < 2 || term.length > 50) {
            return res.status(400).json({ message: "Please type 2 to 50 characters to search." });
        }
        const result = await nutritionService.searchFoods(term);
        res.json(result);
    } catch (error) {
        serverError(res, error);
    }
}

// Serving sizes of one USDA food (loaded only when the user chooses that food)
async function getFoodPortions(req, res) {
    try {
        const fdcId = Number(req.params.fdcId);
        if (!Number.isInteger(fdcId) || fdcId < 1) {
            return res.status(400).json({ message: "Invalid food id." });
        }

        try {
            const portions = await nutritionService.getUsdaPortions(fdcId);
            res.json({ portions: portions });
        } catch (error) {
            // The user can still use the 100 g amount
            console.log("Could not get USDA portions: " + error.message);
            res.json({ portions: [] });
        }
    } catch (error) {
        serverError(res, error);
    }
}

module.exports = { getFoodPortions, getTodayMeals, getMealHistory, addMeal, deleteMeal, searchFoods };
