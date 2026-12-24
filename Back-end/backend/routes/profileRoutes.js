const express = require("express");
const profileController = require("../controllers/profileController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
const requireLogin = authMiddleware.requireLogin;

router.get("/profile", requireLogin, profileController.getProfile);
router.put("/profile", requireLogin, profileController.updateProfile);

router.get("/settings", requireLogin, profileController.getSettings);
router.put("/settings", requireLogin, profileController.updateSettings);

router.get("/bmi", requireLogin, profileController.getBmi);
router.post("/bmi", requireLogin, profileController.calculateBmiFromInput);

module.exports = router;
