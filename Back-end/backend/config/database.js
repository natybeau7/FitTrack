const mysql = require("mysql2/promise");

// This pool is used by the controllers to run queries.
// It is created in setupDatabase() after the database exists.
let pool = null;

function getPool() {
    return pool;
}

const createTableQueries = [
    `CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(150) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        height_cm DECIMAL(5,1) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,

    `CREATE TABLE IF NOT EXISTS user_settings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL UNIQUE,
        theme VARCHAR(10) NOT NULL DEFAULT 'dark',
        notifications BOOLEAN NOT NULL DEFAULT FALSE,
        daily_calorie_goal INT NOT NULL DEFAULT 2000,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,

    // user_id is NULL for the built-in plans, and set for a user's custom plan
    `CREATE TABLE IF NOT EXISTS workout_plans (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        slug VARCHAR(50) NULL,
        name VARCHAR(100) NOT NULL,
        description VARCHAR(255) NOT NULL,
        level VARCHAR(30) NOT NULL,
        days_per_week INT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,

    `CREATE TABLE IF NOT EXISTS exercises (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        muscle_group VARCHAR(50) NOT NULL,
        equipment VARCHAR(50) NOT NULL,
        instructions TEXT NOT NULL,
        source VARCHAR(20) NOT NULL DEFAULT 'local',
        image_url VARCHAR(500) NULL
    )`,

    `CREATE TABLE IF NOT EXISTS plan_exercises (
        id INT AUTO_INCREMENT PRIMARY KEY,
        plan_id INT NOT NULL,
        exercise_id INT NOT NULL,
        sets INT NOT NULL,
        reps_or_duration VARCHAR(60) NOT NULL,
        FOREIGN KEY (plan_id) REFERENCES workout_plans(id) ON DELETE CASCADE,
        FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE
    )`,

    `CREATE TABLE IF NOT EXISTS workout_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        plan_id INT NOT NULL,
        completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (plan_id) REFERENCES workout_plans(id) ON DELETE CASCADE
    )`,

    `CREATE TABLE IF NOT EXISTS weight_records (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        weight_kg DECIMAL(5,1) NOT NULL,
        record_date DATE NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,

    `CREATE TABLE IF NOT EXISTS meals (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        name VARCHAR(100) NOT NULL,
        meal_type VARCHAR(20) NOT NULL,
        calories INT NOT NULL,
        meal_date DATE NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,

    // Exercise GIFs downloaded from WorkoutX are kept here, so each GIF is downloaded only once
    `CREATE TABLE IF NOT EXISTS exercise_gifs (
        gif_id VARCHAR(20) PRIMARY KEY,
        image LONGBLOB NOT NULL
    )`,

    // Codes sent by email for the "Forgot password" page. Only a hash of the code is saved.
    `CREATE TABLE IF NOT EXISTS password_resets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(150) NOT NULL,
        code_hash VARCHAR(255) NOT NULL,
        attempts INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL
    )`,

    // Extra table: foods used for food search when the nutrition API is not available
    `CREATE TABLE IF NOT EXISTS local_foods (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        serving VARCHAR(60) NOT NULL,
        calories INT NOT NULL
    )`
];

// Columns added after the first version of the tables.
// A column that already exists is skipped: runAddColumnQuery() ignores the "duplicate column" error.
// (The words "IF NOT EXISTS" are not used here because MySQL 8 does not understand them.)
const addColumnQueries = [
    "ALTER TABLE weight_records ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP",
    "ALTER TABLE meals ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP",

    // Exercise picture or GIF. NULL = not looked up yet, empty text = looked up but none was found
    "ALTER TABLE exercises ADD COLUMN image_url VARCHAR(500) NULL",

    // Nutrition details. They stay empty (NULL) when the value is not known.
    "ALTER TABLE meals ADD COLUMN protein DECIMAL(6,1) NULL",
    "ALTER TABLE meals ADD COLUMN carbs DECIMAL(6,1) NULL",
    "ALTER TABLE meals ADD COLUMN fat DECIMAL(6,1) NULL",
    "ALTER TABLE meals ADD COLUMN serving_text VARCHAR(80) NULL",
    "ALTER TABLE meals ADD COLUMN food_source VARCHAR(20) NULL",
    "ALTER TABLE local_foods ADD COLUMN category VARCHAR(40) NULL",
    "ALTER TABLE local_foods ADD COLUMN protein DECIMAL(6,1) NULL",
    "ALTER TABLE local_foods ADD COLUMN carbs DECIMAL(6,1) NULL",
    "ALTER TABLE local_foods ADD COLUMN fat DECIMAL(6,1) NULL",
    "ALTER TABLE local_foods ADD COLUMN note VARCHAR(150) NULL"
];

// name, muscle group, equipment, instructions
const seedExercises = [
    ["Push-ups", "Chest", "None", "Keep your body straight and lower your chest toward the floor."],
    ["Squats", "Legs", "None", "Keep your feet shoulder-width apart and bend your knees."],
    ["Plank", "Core", "None", "Keep your body straight and engage your core."],
    ["Jumping Jacks", "Full Body", "None", "Jump while spreading your legs and raising your arms."],
    ["Burpees", "Full Body", "None", "Drop into a squat, kick your feet back, return, and jump up."],
    ["Mountain Climbers", "Core", "None", "Hold a plank position and drive your knees toward your chest alternately."],
    ["High Knees", "Legs", "None", "Run in place while lifting your knees as high as possible."],
    ["Lunges", "Legs", "None", "Step forward and lower your hips until both knees are bent at 90 degrees."],
    ["Diamond Push-ups", "Triceps", "None", "Place hands close together under your chest and lower slowly."],
    ["Bulgarian Split Squats", "Legs", "Bench", "Rest your back foot on a bench and lower into a single-leg squat."],
    ["Incline Push-up", "Chest", "None", "Place your hands on a bench or step, keep your body straight and lower your chest toward it."],
    ["Glute Bridges", "Glutes", "None", "Lie on your back with knees bent and lift your hips upward."],
    ["Jump Rope", "Full Body", "Jump rope", "Keep a steady pace with light jumps on the balls of your feet."],
    ["Squat Jumps", "Legs", "None", "Lower into a squat and explode upward into a jump."],
    ["Calf Raise", "Legs", "None", "Stand on the edge of a step, rise onto your toes and lower your heels slowly."],
    ["Russian Twist", "Core", "None", "Sit with your knees bent and feet lifted, lean back and twist your body from side to side."]
];

// Three built-in exercises were replaced because no GIF exists for them.
// Databases made before that get the new exercise in place of the old one (the plans keep working).
// old name, new name, muscle group, instructions
const replacedExercises = [
    ["Pike Push-ups", "Incline Push-up", "Chest", "Place your hands on a bench or step, keep your body straight and lower your chest toward it."],
    ["Skater Jumps", "Calf Raise", "Legs", "Stand on the edge of a step, rise onto your toes and lower your heels slowly."],
    ["Plank Jacks", "Russian Twist", "Core", "Sit with your knees bent and feet lifted, lean back and twist your body from side to side."]
];

// slug, name, description, level, days per week, then [exercise name, sets, reps or duration]
const seedPlans = [
    ["beginner", "Beginner Full Body", "A simple workout plan to help beginners build strength and fitness.", "Beginner", 3, [
        ["Push-ups", 3, "Repetitions: 10"],
        ["Squats", 3, "Repetitions: 12"],
        ["Plank", 3, "Duration: 30 seconds"],
        ["Jumping Jacks", 3, "Repetitions: 20"]
    ]],
    ["weight-loss", "Weight Loss", "A workout plan designed to help burn calories and improve endurance.", "Fat Burn", 5, [
        ["Burpees", 3, "Repetitions: 12"],
        ["Mountain Climbers", 3, "Duration: 40 seconds"],
        ["High Knees", 4, "Duration: 30 seconds"],
        ["Lunges", 3, "Repetitions: 12 each leg"]
    ]],
    ["muscle-building", "Muscle Building", "Focus on strength training and muscle development.", "Intermediate", 4, [
        ["Diamond Push-ups", 4, "Repetitions: 10"],
        ["Bulgarian Split Squats", 4, "Repetitions: 10 each leg"],
        ["Incline Push-up", 3, "Repetitions: 10"],
        ["Glute Bridges", 4, "Repetitions: 15"]
    ]],
    ["cardio-endurance", "Cardio & Endurance", "Improve your stamina, cardiovascular health, and endurance.", "Stamina", 5, [
        ["Jump Rope", 4, "Duration: 60 seconds"],
        ["Squat Jumps", 3, "Repetitions: 15"],
        ["Calf Raise", 3, "Duration: 45 seconds"],
        ["Russian Twist", 3, "Duration: 30 seconds"]
    ]]
];

// These calorie values are approximate averages, not exact measurements
// To add a new food later, add one more line here and restart the server.
// name, category, serving, calories, protein (g), carbs (g), fat (g)
// These are rounded estimates for a typical home serving, not laboratory values.
const foodNote = "Locally maintained estimate for a typical serving.";
const seedFoods = [
    ["Injera", "Ethiopian dish", "1 piece", 100, 3, 20, 1],
    ["Shiro wot", "Ethiopian dish", "1 cup", 200, 9, 22, 8],
    ["Misir wot (red lentil stew)", "Ethiopian dish", "1 cup", 230, 12, 30, 7],
    ["Doro wot (chicken stew)", "Ethiopian dish", "1 serving", 300, 25, 8, 19],
    ["Kitfo", "Ethiopian dish", "100 g", 250, 20, 1, 18],
    ["Tibs (sauteed beef)", "Ethiopian dish", "1 serving", 350, 30, 5, 23],
    ["Firfir", "Ethiopian dish", "1 plate", 400, 12, 50, 16],
    ["Ful medames", "Ethiopian dish", "1 cup", 250, 14, 36, 6],
    ["Gomen (collard greens)", "Ethiopian dish", "1 cup", 100, 5, 10, 5],
    ["Genfo (porridge)", "Ethiopian dish", "1 bowl", 300, 8, 54, 6],
    ["Kik alicha (yellow split pea stew)", "Ethiopian dish", "1 cup", 220, 12, 30, 6],
    ["Atkilt wot (cabbage and potato)", "Ethiopian dish", "1 cup", 150, 3, 20, 7],
    ["Chechebsa", "Ethiopian dish", "1 plate", 450, 10, 55, 21],
    ["Ayib (cottage cheese)", "Ethiopian dish", "100 g", 100, 11, 3, 4.5],
    ["Dabo (bread)", "Bread and grains", "1 slice", 100, 3, 19, 1],
    ["Bread", "Bread and grains", "1 slice", 80, 3, 14, 1],
    ["White rice (cooked)", "Bread and grains", "1 cup", 205, 4.3, 45, 0.4],
    ["Pasta (cooked)", "Bread and grains", "1 cup", 220, 8, 43, 1.3],
    ["Oatmeal (cooked)", "Bread and grains", "1 cup", 160, 6, 27, 3.2],
    ["Boiled egg", "Protein", "1 egg", 78, 6.3, 0.6, 5.3],
    ["Chicken breast (cooked)", "Protein", "100 g", 165, 31, 0, 3.6],
    ["Banana", "Fruit", "1 medium", 105, 1.3, 27, 0.4],
    ["Apple", "Fruit", "1 medium", 95, 0.5, 25, 0.3],
    ["Milk", "Dairy", "1 cup", 150, 8, 12, 8]
];

async function addSampleData(db) {
    const [plans] = await db.query("SELECT COUNT(*) AS total FROM workout_plans");
    if (plans[0].total === 0) {
        for (let i = 0; i < seedExercises.length; i++) {
            await db.query(
                "INSERT INTO exercises (name, muscle_group, equipment, instructions) VALUES (?, ?, ?, ?)",
                seedExercises[i]
            );
        }

        for (let i = 0; i < seedPlans.length; i++) {
            const plan = seedPlans[i];
            const [result] = await db.query(
                "INSERT INTO workout_plans (slug, name, description, level, days_per_week) VALUES (?, ?, ?, ?, ?)",
                [plan[0], plan[1], plan[2], plan[3], plan[4]]
            );
            const planId = result.insertId;

            const planExercises = plan[5];
            for (let j = 0; j < planExercises.length; j++) {
                const [found] = await db.query("SELECT id FROM exercises WHERE name = ?", [planExercises[j][0]]);
                await db.query(
                    "INSERT INTO plan_exercises (plan_id, exercise_id, sets, reps_or_duration) VALUES (?, ?, ?, ?)",
                    [planId, found[0].id, planExercises[j][1], planExercises[j][2]]
                );
            }
        }
        console.log("Sample workout plans added.");
    }

    // Replaces the old built-in exercises in older databases (the picture is looked up again)
    for (let i = 0; i < replacedExercises.length; i++) {
        const row = replacedExercises[i];
        await db.query(
            "UPDATE exercises SET name = ?, muscle_group = ?, instructions = ?, image_url = NULL WHERE name = ? AND source = 'local'",
            [row[1], row[2], row[3], row[0]]
        );
    }

    // Adds foods that are missing and fills the details of older rows
    for (let i = 0; i < seedFoods.length; i++) {
        const food = seedFoods[i];
        const [found] = await db.query("SELECT id FROM local_foods WHERE name = ?", [food[0]]);
        if (found.length === 0) {
            await db.query(
                "INSERT INTO local_foods (name, category, serving, calories, protein, carbs, fat, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                [food[0], food[1], food[2], food[3], food[4], food[5], food[6], foodNote]
            );
        } else {
            await db.query(
                "UPDATE local_foods SET category = ?, protein = ?, carbs = ?, fat = ?, note = ? WHERE id = ? AND category IS NULL",
                [food[1], food[4], food[5], food[6], foodNote, found[0].id]
            );
        }
    }
}

// The connection settings come from the .env file (or the environment variables of the hosting site).
function getConnectionSettings() {
    const settings = {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD
    };

    // Online databases need an encrypted connection: set DB_SSL=true
    if (process.env.DB_SSL === "true") {
        settings.ssl = { rejectUnauthorized: true };
        // Some hosts (for example Aiven) give a certificate file. Paste its text in DB_SSL_CA.
        if (process.env.DB_SSL_CA) {
            settings.ssl.ca = process.env.DB_SSL_CA.replace(/\\n/g, "\n");
        }
    }
    return settings;
}

// Adds one column. If the column already exists (MySQL error 1060), that is fine.
async function runAddColumnQuery(db, query) {
    try {
        await db.query(query);
    } catch (error) {
        if (error.errno !== 1060) {
            throw error;
        }
    }
}

async function setupDatabase() {
    // Step 1 and 2: create the database if it does not exist.
    // Online hosts often give a ready database and do not allow this, so a failure is not fatal.
    try {
        const firstConnection = await mysql.createConnection(getConnectionSettings());
        await firstConnection.query("CREATE DATABASE IF NOT EXISTS `" + process.env.DB_NAME + "`");
        await firstConnection.end();
    } catch (error) {
        console.log("Could not create the database (it may already exist): " + error.message);
    }

    // Step 3: connect to our database
    const poolSettings = getConnectionSettings();
    poolSettings.database = process.env.DB_NAME;
    poolSettings.dateStrings = true;
    pool = mysql.createPool(poolSettings);

    // The first time the exercise_gifs table is created, the exercise pictures looked up earlier
    // (from another source) are cleared, so they are looked up again and get GIFs.
    const [gifTable] = await pool.query("SHOW TABLES LIKE 'exercise_gifs'");
    const gifTableIsNew = gifTable.length === 0;

    // Step 4: create the tables and the sample data
    for (let i = 0; i < createTableQueries.length; i++) {
        await pool.query(createTableQueries[i]);
    }
    for (let i = 0; i < addColumnQueries.length; i++) {
        await runAddColumnQuery(pool, addColumnQueries[i]);
    }
    if (gifTableIsNew) {
        await pool.query("UPDATE exercises SET image_url = NULL");
    }
    await addSampleData(pool);

    console.log("Database '" + process.env.DB_NAME + "' is ready.");
}

module.exports = { setupDatabase, getPool };
