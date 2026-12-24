const database = require("../config/database");

function serverError(res, error) {
    console.log(error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
}

// Returns the user's weight records (newest first) and some statistics
async function getWeights(req, res) {
    try {
        const db = database.getPool();
        const [rows] = await db.query(
            "SELECT id, weight_kg, record_date FROM weight_records WHERE user_id = ? ORDER BY record_date DESC, id DESC",
            [req.session.userId]
        );

        const records = [];
        for (let i = 0; i < rows.length; i++) {
            records.push({
                id: rows[i].id,
                weightKg: Number(rows[i].weight_kg),
                date: rows[i].record_date
            });
        }

        let stats = null;
        if (records.length > 0) {
            const current = records[0].weightKg;
            const starting = records[records.length - 1].weightKg;
            let lowest = current;
            let highest = current;

            for (let i = 0; i < records.length; i++) {
                if (records[i].weightKg < lowest) {
                    lowest = records[i].weightKg;
                }
                if (records[i].weightKg > highest) {
                    highest = records[i].weightKg;
                }
            }

            stats = {
                current: current,
                starting: starting,
                // positive means weight was lost, negative means weight was gained
                weightLost: Number((starting - current).toFixed(1)),
                lowest: lowest,
                highest: highest,
                totalRecords: records.length
            };
        }

        res.json({ records: records, stats: stats });
    } catch (error) {
        serverError(res, error);
    }
}

async function addWeight(req, res) {
    try {
        const weight = Number(req.body.weight);

        if (req.body.weight === undefined || req.body.weight === "" || isNaN(weight)) {
            return res.status(400).json({ message: "Please enter a valid weight." });
        }
        if (weight < 20 || weight > 500) {
            return res.status(400).json({ message: "Weight must be between 20 and 500 kg." });
        }

        const roundedWeight = Number(weight.toFixed(1));

        const db = database.getPool();
        await db.query(
            "INSERT INTO weight_records (user_id, weight_kg, record_date) VALUES (?, ?, CURDATE())",
            [req.session.userId, roundedWeight]
        );

        res.status(201).json({ message: "Weight recorded successfully!" });
    } catch (error) {
        serverError(res, error);
    }
}

async function deleteWeight(req, res) {
    try {
        const recordId = Number(req.params.id);
        if (!Number.isInteger(recordId)) {
            return res.status(404).json({ message: "Weight record not found." });
        }

        const db = database.getPool();
        const [result] = await db.query(
            "DELETE FROM weight_records WHERE id = ? AND user_id = ?",
            [recordId, req.session.userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Weight record not found." });
        }
        res.json({ message: "Weight record deleted." });
    } catch (error) {
        serverError(res, error);
    }
}

module.exports = { getWeights, addWeight, deleteWeight };
