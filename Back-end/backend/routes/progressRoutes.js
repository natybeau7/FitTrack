const express = require("express");
const progressController = require("../controllers/progressController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
const requireLogin = authMiddleware.requireLogin;

router.get("/weights", requireLogin, progressController.getWeights);
router.post("/weights", requireLogin, progressController.addWeight);
router.delete("/weights/:id", requireLogin, progressController.deleteWeight);

module.exports = router;
