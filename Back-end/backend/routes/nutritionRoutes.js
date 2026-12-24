const express = require("express");
const nutritionController = require("../controllers/nutritionController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
const requireLogin = authMiddleware.requireLogin;

router.get("/meals", requireLogin, nutritionController.getTodayMeals);
router.get("/meals/history", requireLogin, nutritionController.getMealHistory);
router.post("/meals", requireLogin, nutritionController.addMeal);
router.delete("/meals/:id", requireLogin, nutritionController.deleteMeal);

router.get("/foods/search", requireLogin, nutritionController.searchFoods);
router.get("/foods/usda/:fdcId/portions", requireLogin, nutritionController.getFoodPortions);

module.exports = router;
