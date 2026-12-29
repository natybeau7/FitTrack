const database = require("../config/database");
const exerciseService = require("../services/exerciseService");

function serverError(res, error) {
    console.log(error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
}

// A user can see the built-in plans (user_id is NULL) and their own plans only
async function findAllowedPlan(db, planId, userId) {
    const [plans] = await db.query(
        "SELECT id, user_id, name, description, level, days_per_week FROM workout_plans WHERE id = ? AND (user_id IS NULL OR user_id = ?)",
        [planId, userId]
    );
    if (plans.length === 0) {
        return null;
    }
    return plans[0];
}

async function getPlans(req, res) {
    try {
        const db = database.getPool();
        const [rows] = await db.query(
            `SELECT p.id, p.user_id, p.name, p.description, p.level, p.days_per_week,
                (SELECT COUNT(*) FROM plan_exercises pe WHERE pe.plan_id = p.id) AS exercise_count
             FROM workout_plans p
             WHERE p.user_id IS NULL OR p.user_id = ?
             ORDER BY p.user_id IS NOT NULL, p.id`,
            [req.session.userId]
        );

        const plans = [];
        for (let i = 0; i < rows.length; i++) {
            plans.push({
                id: rows[i].id,
                name: rows[i].name,
                description: rows[i].description,
                level: rows[i].level,
                daysPerWeek: rows[i].days_per_week,
                exerciseCount: rows[i].exercise_count,
                isCustom: rows[i].user_id !== null
            });
        }
        res.json(plans);
    } catch (error) {
        serverError(res, error);
    }
}

async function getPlan(req, res) {
    try {
        const planId = Number(req.params.id);
        if (!Number.isInteger(planId)) {
            return res.status(404).json({ message: "Workout plan not found." });
        }

        const db = database.getPool();
        const plan = await findAllowedPlan(db, planId, req.session.userId);
        if (plan === null) {
            return res.status(404).json({ message: "Workout plan not found." });
        }

        const [rows] = await db.query(
            `SELECT e.id AS exercise_id, e.name, e.muscle_group, e.equipment, e.instructions, e.image_url, pe.sets, pe.reps_or_duration
             FROM plan_exercises pe
             JOIN exercises e ON e.id = pe.exercise_id
             WHERE pe.plan_id = ?
             ORDER BY pe.id`,
            [planId]
        );

        const exercises = [];
        for (let i = 0; i < rows.length; i++) {
            // NULL means we never looked for a picture. We look once and save the answer
            // (an empty text means "looked, but nothing was found").
            if (rows[i].image_url === null) {
                rows[i].image_url = await findAndSaveImage(db, rows[i].exercise_id, rows[i].name);
            }

            exercises.push({
                image: rows[i].image_url === "" ? null : rows[i].image_url,
                name: rows[i].name,
                muscleGroup: rows[i].muscle_group,
                equipment: rows[i].equipment,
                instructions: rows[i].instructions,
                sets: rows[i].sets,
                repsOrDuration: rows[i].reps_or_duration
            });
        }

        res.json({
            id: plan.id,
            name: plan.name,
            description: plan.description,
            level: plan.level,
            daysPerWeek: plan.days_per_week,
            isCustom: plan.user_id !== null,
            exercises: exercises
        });
    } catch (error) {
        serverError(res, error);
    }
}

// Only web pictures (https) and our own GIF addresses are saved. Anything else becomes an empty text.
function cleanImageAddress(address) {
    if (typeof address !== "string") {
        return "";
    }
    if (address.indexOf("/api/gifs/") === 0 && exerciseService.isGifId(address.slice(10))) {
        return address;
    }
    if (address.indexOf("https://") === 0) {
        return address.slice(0, 500);
    }
    return "";
}

// Looks for an exercise picture/GIF online and saves the result in the exercises table
async function findAndSaveImage(db, exerciseId, exerciseName) {
    let image = "";
    try {
        const found = await exerciseService.findImageByName(exerciseName);
        if (found !== null) {
            image = found.slice(0, 500);
        }
    } catch (error) {
        // The online lists are not available now, so we try again the next time
        return null;
    }

    await db.query("UPDATE exercises SET image_url = ? WHERE id = ?", [image, exerciseId]);
    return image;
}

// Sends one exercise GIF to the browser. The GIF is downloaded from WorkoutX only the first time
// and then kept in our own database, because the free WorkoutX plan has only 500 requests.
async function getGif(req, res) {
    try {
        const gifId = String(req.params.id || "");
        if (!exerciseService.isGifId(gifId)) {
            return res.status(404).send("Not found.");
        }

        const db = database.getPool();
        const [rows] = await db.query("SELECT image FROM exercise_gifs WHERE gif_id = ?", [gifId]);

        let picture = null;
        if (rows.length > 0) {
            picture = rows[0].image;
        } else {
            picture = await exerciseService.downloadGif(gifId);
            if (picture === null) {
                return res.status(404).send("Not found.");
            }
            await db.query("INSERT IGNORE INTO exercise_gifs (gif_id, image) VALUES (?, ?)", [gifId, picture]);
        }

        res.set("Content-Type", "image/gif");
        res.set("Cache-Control", "private, max-age=86400");
        res.send(picture);
    } catch (error) {
        console.log(error);
        res.status(500).send("Something went wrong.");
    }
}

// Runs once when the server starts: finds pictures for exercises that have none yet,
// so the workout pages open fast.
async function fillMissingImages() {
    try {
        const db = database.getPool();
        const [rows] = await db.query("SELECT id, name FROM exercises WHERE image_url IS NULL");
        for (let i = 0; i < rows.length; i++) {
            await findAndSaveImage(db, rows[i].id, rows[i].name);
        }
        console.log("Exercise pictures checked: " + rows.length);
    } catch (error) {
        console.log("Could not fill the exercise pictures: " + error.message);
    }
}

async function createPlan(req, res) {
    let connection = null;
    try {
        const name = String(req.body.name || "").trim();
        let description = String(req.body.description || "").trim();
        const daysPerWeek = Number(req.body.daysPerWeek);
        const exercises = req.body.exercises;

        if (name === "" || name.length > 100) {
            return res.status(400).json({ message: "Please enter a plan name (up to 100 characters)." });
        }
        if (description.length > 255) {
            return res.status(400).json({ message: "The description must be 255 characters or fewer." });
        }
        if (description === "") {
            description = "My custom workout plan.";
        }
        if (!Number.isInteger(daysPerWeek) || daysPerWeek < 1 || daysPerWeek > 7) {
            return res.status(400).json({ message: "Days per week must be a number from 1 to 7." });
        }
        if (!Array.isArray(exercises) || exercises.length === 0) {
            return res.status(400).json({ message: "Please add at least one exercise." });
        }
        if (exercises.length > 20) {
            return res.status(400).json({ message: "A plan can have up to 20 exercises." });
        }

        // Check every exercise and keep a clean copy
        const cleanExercises = [];
        for (let i = 0; i < exercises.length; i++) {
            const exerciseName = String(exercises[i].name || "").trim();
            const sets = Number(exercises[i].sets);
            const repsOrDuration = String(exercises[i].repsOrDuration || "").trim();

            if (exerciseName === "" || exerciseName.length > 100) {
                return res.status(400).json({ message: "Each exercise needs a name (up to 100 characters)." });
            }
            if (!Number.isInteger(sets) || sets < 1 || sets > 20) {
                return res.status(400).json({ message: "Sets must be a number from 1 to 20." });
            }
            if (repsOrDuration === "" || repsOrDuration.length > 60) {
                return res.status(400).json({ message: "Each exercise needs repetitions or a duration (up to 60 characters)." });
            }

            let source = "custom";
            if (exercises[i].source === "wger" || exercises[i].source === "workoutx") {
                source = exercises[i].source;
            }

            cleanExercises.push({
                name: exerciseName,
                sets: sets,
                repsOrDuration: repsOrDuration,
                muscleGroup: String(exercises[i].muscleGroup || "Other").trim().slice(0, 50),
                equipment: String(exercises[i].equipment || "None").trim().slice(0, 50),
                instructions: String(exercises[i].instructions || "No instructions added.").trim().slice(0, 1000),
                source: source,
                image: cleanImageAddress(exercises[i].image)
            });
        }

        const db = database.getPool();
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [planResult] = await connection.query(
            "INSERT INTO workout_plans (user_id, name, description, level, days_per_week) VALUES (?, ?, ?, 'Custom', ?)",
            [req.session.userId, name, description, daysPerWeek]
        );
        const planId = planResult.insertId;

        // Each custom plan gets its own exercise rows, so plans never share a user's text
        for (let i = 0; i < cleanExercises.length; i++) {
            const ex = cleanExercises[i];
            const [exerciseResult] = await connection.query(
                "INSERT INTO exercises (name, muscle_group, equipment, instructions, source, image_url) VALUES (?, ?, ?, ?, ?, ?)",
                [ex.name, ex.muscleGroup, ex.equipment, ex.instructions, ex.source, ex.image]
            );
            await connection.query(
                "INSERT INTO plan_exercises (plan_id, exercise_id, sets, reps_or_duration) VALUES (?, ?, ?, ?)",
                [planId, exerciseResult.insertId, ex.sets, ex.repsOrDuration]
            );
        }

        await connection.commit();
        res.status(201).json({ message: "Custom plan created.", id: planId });
    } catch (error) {
        if (connection !== null) {
            await connection.rollback();
        }
        serverError(res, error);
    } finally {
        if (connection !== null) {
            connection.release();
        }
    }
}

async function deletePlan(req, res) {
    let connection = null;
    try {
        const planId = Number(req.params.id);
        if (!Number.isInteger(planId)) {
            return res.status(404).json({ message: "Workout plan not found." });
        }

        const db = database.getPool();

        // Only the owner can delete a plan, and built-in plans have no owner
        const [plans] = await db.query(
            "SELECT id FROM workout_plans WHERE id = ? AND user_id = ?",
            [planId, req.session.userId]
        );
        if (plans.length === 0) {
            return res.status(404).json({ message: "Workout plan not found." });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Custom exercises belong to this plan only, so they are removed with it
        await connection.query(
            "DELETE FROM exercises WHERE source <> 'local' AND id IN (SELECT exercise_id FROM plan_exercises WHERE plan_id = ?)",
            [planId]
        );
        await connection.query("DELETE FROM workout_plans WHERE id = ? AND user_id = ?", [planId, req.session.userId]);

        await connection.commit();
        res.json({ message: "Plan deleted." });
    } catch (error) {
        if (connection !== null) {
            await connection.rollback();
        }
        serverError(res, error);
    } finally {
        if (connection !== null) {
            connection.release();
        }
    }
}

// A user can record at most 3 workouts in any rolling 12 hours
const maxWorkoutsPer12Hours = 3;

async function logWorkout(req, res) {
    let connection = null;
    try {
        const planId = Number(req.body.planId);
        if (!Number.isInteger(planId)) {
            return res.status(400).json({ message: "Please choose a workout plan." });
        }

        const db = database.getPool();
        const plan = await findAllowedPlan(db, planId, req.session.userId);
        if (plan === null) {
            return res.status(404).json({ message: "Workout plan not found." });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Lock this user's row so two quick requests are checked one after the other
        await connection.query("SELECT id FROM users WHERE id = ? FOR UPDATE", [req.session.userId]);

        // The same plan sent again within a minute is a repeated click, not a new workout
        const [repeated] = await connection.query(
            `SELECT id FROM workout_logs
             WHERE user_id = ? AND plan_id = ? AND completed_at > DATE_SUB(NOW(), INTERVAL 1 MINUTE)`,
            [req.session.userId, planId]
        );

        if (repeated.length === 0) {
            const [recent] = await connection.query(
                `SELECT COUNT(*) AS total FROM workout_logs
                 WHERE user_id = ? AND completed_at > DATE_SUB(NOW(), INTERVAL 12 HOUR)`,
                [req.session.userId]
            );

            if (recent[0].total >= maxWorkoutsPer12Hours) {
                await connection.rollback();
                return res.status(429).json({
                    message: "You have reached the limit of " + maxWorkoutsPer12Hours +
                        " completed workouts in 12 hours. Great work! Rest up and come back later."
                });
            }

            await connection.query("INSERT INTO workout_logs (user_id, plan_id) VALUES (?, ?)", [req.session.userId, planId]);
        }

        const [count] = await connection.query("SELECT COUNT(*) AS total FROM workout_logs WHERE user_id = ?", [req.session.userId]);
        await connection.commit();
        res.status(201).json({ message: "Workout completed!", totalWorkouts: count[0].total });
    } catch (error) {
        if (connection !== null) {
            await connection.rollback();
        }
        serverError(res, error);
    } finally {
        if (connection !== null) {
            connection.release();
        }
    }
}

async function getHistory(req, res) {
    try {
        const db = database.getPool();
        const [rows] = await db.query(
            `SELECT l.id, p.name, l.completed_at
             FROM workout_logs l
             JOIN workout_plans p ON p.id = l.plan_id
             WHERE l.user_id = ?
             ORDER BY l.completed_at DESC, l.id DESC
             LIMIT 20`,
            [req.session.userId]
        );
        const [count] = await db.query("SELECT COUNT(*) AS total FROM workout_logs WHERE user_id = ?", [req.session.userId]);

        const logs = [];
        for (let i = 0; i < rows.length; i++) {
            logs.push({ id: rows[i].id, planName: rows[i].name, completedAt: rows[i].completed_at });
        }
        res.json({ totalWorkouts: count[0].total, logs: logs });
    } catch (error) {
        serverError(res, error);
    }
}

async function searchExercises(req, res) {
    try {
        const term = String(req.query.term || "").trim();
        if (term.length < 2 || term.length > 50) {
            return res.status(400).json({ message: "Please type 2 to 50 characters to search." });
        }
        const result = await exerciseService.searchExercises(term);
        res.json(result);
    } catch (error) {
        serverError(res, error);
    }
}

module.exports = { getPlans, getPlan, createPlan, deletePlan, logWorkout, getHistory, searchExercises, fillMissingImages, getGif };
