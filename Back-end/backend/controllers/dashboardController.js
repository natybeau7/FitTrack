const database = require("../config/database");
const profileController = require("./profileController");

// Everything the dashboard needs, for the logged-in user only
async function getDashboard(req, res) {
    try {
        const db = database.getPool();
        const userId = req.session.userId;

        const [users] = await db.query("SELECT full_name, height_cm FROM users WHERE id = ?", [userId]);
        if (users.length === 0) {
            return res.status(401).json({ message: "Please log in first." });
        }

        // Workout statistics
        const [workoutStats] = await db.query(
            `SELECT
                COUNT(*) AS total,
                COALESCE(SUM(DATE(completed_at) = CURDATE()), 0) AS today,
                COALESCE(SUM(completed_at >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)), 0) AS this_week
             FROM workout_logs WHERE user_id = ?`,
            [userId]
        );

        // Weight: the newest record is the current weight, the oldest is the starting weight
        const [weights] = await db.query(
            "SELECT weight_kg FROM weight_records WHERE user_id = ? ORDER BY record_date DESC, id DESC",
            [userId]
        );

        let currentWeight = null;
        let weightLost = null;
        let bmi = null;
        if (weights.length > 0) {
            currentWeight = Number(weights[0].weight_kg);
            const startingWeight = Number(weights[weights.length - 1].weight_kg);
            weightLost = Number((startingWeight - currentWeight).toFixed(1));
            bmi = profileController.calculateBmi(Number(users[0].height_cm), currentWeight);
        }

        // Calories eaten today and the daily goal
        const [calories] = await db.query(
            "SELECT COALESCE(SUM(calories), 0) AS total FROM meals WHERE user_id = ? AND meal_date = CURDATE()",
            [userId]
        );

        let dailyGoal = 2000;
        const [settings] = await db.query("SELECT daily_calorie_goal FROM user_settings WHERE user_id = ?", [userId]);
        if (settings.length > 0) {
            dailyGoal = settings[0].daily_calorie_goal;
        }

        // The 5 newest things the user did: workouts, meals and weight records together
        const [activityRows] = await db.query(
            `SELECT title, description, happened_at FROM (
                SELECT 'Completed Workout' AS title, p.name AS description, l.completed_at AS happened_at
                FROM workout_logs l JOIN workout_plans p ON p.id = l.plan_id
                WHERE l.user_id = ?
                UNION ALL
                SELECT 'Added Meal', CONCAT(name, ' (', calories, ' kcal)'), created_at
                FROM meals WHERE user_id = ?
                UNION ALL
                SELECT 'Recorded Weight', CONCAT('Weight: ', weight_kg, ' kg'), created_at
                FROM weight_records WHERE user_id = ?
             ) AS activity
             ORDER BY happened_at DESC
             LIMIT 5`,
            [userId, userId, userId]
        );

        const recentActivity = [];
        for (let i = 0; i < activityRows.length; i++) {
            recentActivity.push({
                title: activityRows[i].title,
                description: activityRows[i].description,
                happenedAt: activityRows[i].happened_at
            });
        }

        const totalCalories = Number(calories[0].total);

        res.json({
            fullName: users[0].full_name,
            workouts: {
                today: Number(workoutStats[0].today),
                thisWeek: Number(workoutStats[0].this_week),
                total: workoutStats[0].total
            },
            currentWeight: currentWeight,
            weightLost: weightLost,
            bmi: bmi,
            calories: {
                today: totalCalories,
                goal: dailyGoal,
                remaining: dailyGoal - totalCalories
            },
            recentActivity: recentActivity
        });
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: "Something went wrong. Please try again." });
    }
}

module.exports = { getDashboard };
