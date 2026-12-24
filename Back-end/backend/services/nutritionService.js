const database = require("../config/database");
const cache = require("./cache");

// Saved USDA answers: searches for 1 hour, food details for 24 hours
const searchCache = cache.createCache(60, 200);
const detailCache = cache.createCache(1440, 200);

function usdaAddress() {
    return process.env.USDA_BASE_URL || "https://api.nal.usda.gov/fdc/v1";
}

// Rounds a number to 1 decimal. Returns null when the value is missing, so we never invent a number.
function cleanNumber(value) {
    if (value === undefined || value === null || isNaN(Number(value))) {
        return null;
    }
    return Math.round(Number(value) * 10) / 10;
}

// Searches our own food list (includes the Ethiopian foods)
async function searchLocalFoods(term) {
    const db = database.getPool();
    const [rows] = await db.query(
        `SELECT id, name, category, serving, calories, protein, carbs, fat, note
         FROM local_foods WHERE name LIKE ? ORDER BY name LIMIT 10`,
        ["%" + term + "%"]
    );

    const foods = [];
    for (let i = 0; i < rows.length; i++) {
        foods.push({
            source: "local",
            id: rows[i].id,
            name: rows[i].name,
            category: rows[i].category,
            serving: rows[i].serving,
            calories: rows[i].calories,
            protein: cleanNumber(rows[i].protein),
            carbs: cleanNumber(rows[i].carbs),
            fat: cleanNumber(rows[i].fat),
            note: rows[i].note
        });
    }
    return foods;
}

// Calls the USDA API. The error text only has the status, because the web address contains the key.
async function callUsda(path, params) {
    const apiKey = process.env.USDA_API_KEY;
    if (!apiKey) {
        const error = new Error("No USDA API key in the .env file");
        error.reason = "no_key";
        throw error;
    }

    const url = new URL(usdaAddress() + path);
    for (const name in params) {
        url.searchParams.set(name, params[name]);
    }
    url.searchParams.set("api_key", apiKey);

    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
        const error = new Error("USDA answered with status " + response.status);
        if (response.status === 429) {
            error.reason = "rate_limited";
        } else if (response.status === 400 || response.status === 401 || response.status === 403) {
            error.reason = "bad_key";
        } else {
            error.reason = "unavailable";
        }
        throw error;
    }
    return await response.json();
}

// Finds one nutrient (by its USDA number) in the list. Returns null when it is not there.
function findNutrient(nutrients, numbers) {
    for (let n = 0; n < numbers.length; n++) {
        for (let i = 0; i < nutrients.length; i++) {
            if (String(nutrients[i].nutrientNumber) === numbers[n] && nutrients[i].value !== undefined) {
                return cleanNumber(nutrients[i].value);
            }
        }
    }
    return null;
}

// Searches the USDA FoodData Central API. All USDA values are for 100 g of food.
async function searchUsdaFoods(term) {
    const key = term.toLowerCase();
    const saved = searchCache.get(key);
    if (saved !== null) {
        return saved;
    }

    // Foundation and SR Legacy are the checked, generic foods. Branded products are left out on purpose.
    const data = await callUsda("/foods/search", {
        query: term,
        pageSize: "15",
        dataType: "Foundation,SR Legacy"
    });

    const foods = [];
    const seenNames = [];
    const list = data.foods || [];
    for (let i = 0; i < list.length && foods.length < 10; i++) {
        const item = list[i];
        const nutrients = item.foodNutrients || [];

        // 208 is Energy. Foundation foods often only have the Atwater energy values (957 and 958).
        const calories = findNutrient(nutrients, ["208", "957", "958"]);
        if (calories === null) {
            continue;
        }

        // Skip results that have the same name as an earlier result
        const lowerName = String(item.description).toLowerCase();
        if (seenNames.indexOf(lowerName) !== -1) {
            continue;
        }
        seenNames.push(lowerName);

        foods.push({
            source: "usda",
            id: item.fdcId,
            name: item.description,
            category: item.foodCategory || null,
            serving: "100 g",
            servingGrams: 100,
            calories: Math.round(calories),
            protein: findNutrient(nutrients, ["203"]),
            carbs: findNutrient(nutrients, ["205"]),
            fat: findNutrient(nutrients, ["204"]),
            note: null
        });
    }

    searchCache.set(key, foods);
    return foods;
}

// Gets the serving sizes (portions) of one USDA food, for example "1 cup = 244 g"
async function getUsdaPortions(fdcId) {
    const saved = detailCache.get(fdcId);
    if (saved !== null) {
        return saved;
    }

    // The full answer is needed here, because the abridged answer has no foodPortions
    const data = await callUsda("/food/" + fdcId, {});

    const portions = [];
    const list = data.foodPortions || [];
    for (let i = 0; i < list.length; i++) {
        const grams = Number(list[i].gramWeight);
        if (!(grams > 0)) {
            continue;
        }

        // Build a readable name from the parts the USDA gives us
        let label = "";
        if (list[i].portionDescription && list[i].portionDescription !== "Quantity not specified") {
            label = list[i].portionDescription;
        } else {
            const unit = list[i].measureUnit && list[i].measureUnit.name !== "undetermined" ? list[i].measureUnit.name : "";
            label = (list[i].amount || 1) + " " + unit + " " + (list[i].modifier || "");
        }
        label = label.replace(/\s+/g, " ").trim();
        if (label === "") {
            continue;
        }

        portions.push({ label: label + " (" + Math.round(grams) + " g)", grams: cleanNumber(grams) });
        if (portions.length >= 8) {
            break;
        }
    }

    detailCache.set(fdcId, portions);
    return portions;
}

// Our own foods come first. If the USDA API fails, the local foods are still returned.
// usdaStatus is "ok", "no_key", "bad_key", "rate_limited" or "unavailable".
async function searchFoods(term) {
    const localFoods = await searchLocalFoods(term);

    let usdaFoods = [];
    let usdaStatus = "ok";
    try {
        usdaFoods = await searchUsdaFoods(term);
    } catch (error) {
        console.log("Could not use the USDA API: " + error.message);
        usdaStatus = error.reason || "unavailable";
    }

    return {
        foods: localFoods.concat(usdaFoods),
        usdaStatus: usdaStatus,
        usdaAvailable: usdaStatus === "ok"
    };
}

module.exports = { searchFoods, getUsdaPortions };
