const database = require("../config/database");
const cache = require("./cache");

// Saved WorkoutDB searches (kept for 1 hour) so the free monthly request limit is not wasted
const workoutDbCache = cache.createCache(60, 200);

// When WorkoutDB does not answer, we do not ask it again for 5 minutes (until this time)
let workoutDbPausedUntil = 0;

// The wger exercises are downloaded once and kept here until the server stops
let wgerExercises = null;

function removeHtmlTags(text) {
    return text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

// Downloads the exercise list from wger (about 1000 exercises, 200 per page)
async function loadWgerExercises() {
    const allExercises = [];
    let url = "https://wger.de/api/v2/exerciseinfo/?limit=200&format=json";

    while (url) {
        if (url.indexOf("https://wger.de/") !== 0) {
            throw new Error("Unexpected address from wger");
        }

        const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
        if (!response.ok) {
            throw new Error("wger answered with status " + response.status);
        }
        const data = await response.json();

        for (let i = 0; i < data.results.length; i++) {
            const item = data.results[i];

            // language 2 is English
            let english = null;
            for (let j = 0; j < item.translations.length; j++) {
                if (item.translations[j].language === 2) {
                    english = item.translations[j];
                    break;
                }
            }
            if (english === null || english.name === "") {
                continue;
            }

            let muscleGroup = item.category.name;
            if (item.muscles.length > 0) {
                muscleGroup = item.muscles[0].name_en || item.muscles[0].name;
            }

            const equipmentNames = [];
            for (let j = 0; j < item.equipment.length; j++) {
                equipmentNames.push(item.equipment[j].name);
            }

            let instructions = removeHtmlTags(english.description || "").slice(0, 600);
            if (instructions === "") {
                instructions = "No instructions available.";
            }

            // The first picture of the exercise (if there is one)
            let image = null;
            if (item.images.length > 0) {
                image = cleanImageAddress(item.images[0].image);
            }

            allExercises.push({
                image: image,
                name: english.name,
                muscleGroup: muscleGroup,
                equipment: equipmentNames.length > 0 ? equipmentNames.join(", ") : "None",
                instructions: instructions
            });
        }

        url = data.next;
    }

    return allExercises;
}

// Only web pictures are used, nothing else is allowed in the image address
function cleanImageAddress(address) {
    if (typeof address === "string" && address.indexOf("https://") === 0) {
        return address;
    }
    return null;
}

// Searches WorkoutDB (https://work-out-db.com). The API key stays here in the backend.
async function searchWorkoutDb(term) {
    const apiKey = process.env.WORKOUTDB_API_KEY;
    if (!apiKey) {
        const error = new Error("No WorkoutDB API key in the .env file");
        error.reason = "no_key";
        throw error;
    }

    if (Date.now() < workoutDbPausedUntil) {
        const error = new Error("WorkoutDB did not answer a moment ago, so it is skipped for now");
        error.reason = "unavailable";
        throw error;
    }

    const key = term.toLowerCase();
    const saved = workoutDbCache.get(key);
    if (saved !== null) {
        return saved;
    }

    const address = process.env.WORKOUTDB_BASE_URL || "https://api.work-out-db.com";
    const url = new URL(address + "/v1/exercises/search");
    url.searchParams.set("q", term);
    url.searchParams.set("limit", "10");
    url.searchParams.set("lang", "en");

    let response = null;
    try {
        response = await fetch(url, {
            headers: { "X-API-Key": apiKey },
            signal: AbortSignal.timeout(10000)
        });
    } catch (error) {
        workoutDbPausedUntil = Date.now() + 5 * 60 * 1000;
        throw error;
    }
    if (!response.ok) {
        const error = new Error("WorkoutDB answered with status " + response.status);
        if (response.status === 401 || response.status === 403) {
            error.reason = "bad_key";
        } else if (response.status === 429) {
            error.reason = "rate_limited";
        } else {
            error.reason = "unavailable";
        }
        throw error;
    }

    // The answer looks like { data: [ ...exercises ], meta: {...} }
    const body = await response.json();
    if (!body || !Array.isArray(body.data)) {
        const error = new Error("WorkoutDB sent an answer we do not understand");
        error.reason = "unavailable";
        throw error;
    }

    const exercises = [];
    for (let i = 0; i < body.data.length; i++) {
        const item = body.data[i];
        if (!item.name) {
            continue;
        }

        // Not every exercise has every field, so each one is checked
        let instructions = "No instructions available.";
        if (Array.isArray(item.instructions) && item.instructions.length > 0) {
            instructions = item.instructions.join(" ").slice(0, 600);
        } else if (item.description) {
            instructions = String(item.description).slice(0, 600);
        }

        // The demonstration picture: GIF first, then the first photo, then the video poster
        let image = null;
        const media = item.media || {};
        image = cleanImageAddress(item.gifUrl) || cleanImageAddress(media.gif);
        if (image === null && Array.isArray(media.photos)) {
            image = cleanImageAddress(media.photos[0]);
        }
        if (image === null && media.video) {
            image = cleanImageAddress(media.video.poster);
        }

        exercises.push({
            name: String(item.name).slice(0, 100),
            muscleGroup: String(item.target || item.bodyPart || "Other").slice(0, 50),
            equipment: String(item.equipment || "None").slice(0, 50),
            instructions: instructions,
            difficulty: item.difficulty || null,
            image: image
        });
    }

    workoutDbCache.set(key, exercises);
    return exercises;
}

// Searches the exercises in this order: WorkoutDB, wger, then the exercises saved in our database.
// apiStatus tells the page why WorkoutDB was not used ("ok", "no_key", "bad_key", "rate_limited" or "unavailable").
async function searchExercises(term) {
    let apiStatus = "ok";
    try {
        const exercises = await searchWorkoutDb(term);
        return { source: "workoutdb", apiStatus: "ok", exercises: exercises };
    } catch (error) {
        console.log("Could not use the WorkoutDB API: " + error.message);
        apiStatus = error.reason || "unavailable";
    }

    try {
        if (wgerExercises === null) {
            wgerExercises = await loadWgerExercises();
        }

        const lowerTerm = term.toLowerCase();
        const matches = [];
        for (let i = 0; i < wgerExercises.length && matches.length < 10; i++) {
            if (wgerExercises[i].name.toLowerCase().indexOf(lowerTerm) !== -1) {
                matches.push(wgerExercises[i]);
            }
        }
        return { source: "wger", apiStatus: apiStatus, exercises: matches };
    } catch (error) {
        console.log("Could not use the wger API: " + error.message);

        const db = database.getPool();
        const [rows] = await db.query(
            "SELECT name, muscle_group AS muscleGroup, equipment, instructions FROM exercises WHERE source = 'local' AND name LIKE ? ORDER BY name LIMIT 10",
            ["%" + term + "%"]
        );
        return { source: "local", apiStatus: apiStatus, exercises: rows };
    }
}

// Finds a picture or GIF for an exercise name. Returns null when none is found.
async function findImageByName(name) {
    const result = await searchExercises(name);
    if (result.source === "local") {
        throw new Error("The online exercise lists are not available");
    }
    for (let i = 0; i < result.exercises.length; i++) {
        if (result.exercises[i].image) {
            return result.exercises[i].image;
        }
    }
    return null;
}

module.exports = { searchExercises, findImageByName };
