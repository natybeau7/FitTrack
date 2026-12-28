const express = require("express");
const workoutController = require("../controllers/workoutController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
const requireLogin = authMiddleware.requireLogin;

router.get("/plans", requireLogin, workoutController.getPlans);
router.get("/plans/:id", requireLogin, workoutController.getPlan);
router.post("/plans", requireLogin, workoutController.createPlan);
router.delete("/plans/:id", requireLogin, workoutController.deletePlan);

router.post("/workout-logs", requireLogin, workoutController.logWorkout);
router.get("/workout-logs", requireLogin, workoutController.getHistory);


router.get("/gifs/:id", requireLogin, workoutController.getGif);
router.get("/exercises/search", requireLogin, workoutController.searchExercises);

module.exports = router;
