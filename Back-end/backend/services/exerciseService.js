const database = require("../config/database");
const cache = require("./cache");

// Saved WorkoutX searches (kept for 1 hour) so the free request limit is not wasted
const workoutXCache = cache.createCache(60, 200);

// When WorkoutX does not answer, we do not ask it again for 5 minutes (until this time)
let workoutXPausedUntil = 0;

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

// Makes a name easier to find: "Push-ups" becomes "push-up", "Squats" becomes "squat"
function simplifyName(name) {
    let text = name.toLowerCase().trim();
    if (text.length > 3 && text.charAt(text.length - 1) === "s") {
        text = text.slice(0, text.length - 1);
    }
    return text;
}

// Searches WorkoutX (https://workoutxapp.com). The API key stays here in the backend.
// The free plan has only 500 requests in total, so every answer is saved for 1 hour.
async function searchWorkoutX(term) {
    const apiKey = process.env.WORKOUTX_API_KEY;
    if (!apiKey) {
        const error = new Error("No WorkoutX API key in the .env file");
        error.reason = "no_key";
        throw error;
    }

    if (Date.now() < workoutXPausedUntil) {
        const error = new Error("WorkoutX did not answer a moment ago, so it is skipped for now");
        error.reason = "unavailable";
        throw error;
    }

    const searchText = simplifyName(term);
    const saved = workoutXCache.get(searchText);
    if (saved !== null) {
        return saved;
    }

    const address = process.env.WORKOUTX_BASE_URL || "https://api.workoutxapp.com";
    const url = new URL(address + "/v1/exercises/name/" + encodeURIComponent(searchText));
    url.searchParams.set("limit", "50");

    let response = null;
    try {
        response = await fetch(url, {
            headers: { "X-WorkoutX-Key": apiKey },
            signal: AbortSignal.timeout(10000)
        });
    } catch (error) {
        workoutXPausedUntil = Date.now() + 5 * 60 * 1000;
        throw error;
    }

    if (!response.ok) {
        const error = new Error("WorkoutX answered with status " + response.status);
        if (response.status === 401 || response.status === 403) {
            error.reason = "bad_key";
        } else if (response.status === 429) {
            error.reason = "rate_limited";
        } else {
            error.reason = "unavailable";
        }
        throw error;
    }

    // The answer looks like { total: 14, count: 5, data: [ ...exercises ] }
    const body = await response.json();
    if (!body || !Array.isArray(body.data)) {
        const error = new Error("WorkoutX sent an answer we do not understand");
        error.reason = "unavailable";
        throw error;
    }

    const exercises = [];
    for (let i = 0; i < body.data.length; i++) {
        const item = body.data[i];
        if (!item.name) {
            continue;
        }

        let instructions = "No instructions available.";
        if (Array.isArray(item.instructions) && item.instructions.length > 0) {
            instructions = item.instructions.join(" ").slice(0, 600);
        }

        // The GIF needs our API key, so the browser gets it from our own server (see getGif)
        let image = null;
        if (isGifId(item.id)) {
            image = "/api/gifs/" + item.id;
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

    // Many exercises can match a word. The shortest names are the closest to what was typed,
    // so the 5 shortest are kept (this saves GIF downloads too).
    exercises.sort(function (a, b) {
        return a.name.length - b.name.length;
    });
    const closest = exercises.slice(0, 5);

    workoutXCache.set(searchText, closest);
    return closest;
}

// A GIF id is only letters, numbers, "-" and "_" (for example "0492")
function isGifId(id) {
    return typeof id === "string" && /^[A-Za-z0-9_-]{1,20}$/.test(id);
}

// Downloads one GIF from WorkoutX. Returns the picture bytes, or null when it cannot be downloaded.
async function downloadGif(gifId) {
    const apiKey = process.env.WORKOUTX_API_KEY;
    if (!apiKey || !isGifId(gifId)) {
        return null;
    }

    const address = process.env.WORKOUTX_BASE_URL || "https://api.workoutxapp.com";
    try {
        const response = await fetch(address + "/v1/gifs/" + gifId + ".gif", {
            headers: { "X-WorkoutX-Key": apiKey },
            signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) {
            return null;
        }
        return Buffer.from(await response.arrayBuffer());
    } catch (error) {
        console.log("Could not download the GIF: " + error.message);
        return null;
    }
}

// Searches the exercises in this order: WorkoutX, wger, then the exercises saved in our database.
// apiStatus tells the page why WorkoutX was not used ("ok", "no_key", "bad_key", "rate_limited" or "unavailable").
async function searchExercises(term) {
    let apiStatus = "ok";
    try {
        const exercises = await searchWorkoutX(term);
        if (exercises.length > 0) {
            return { source: "workoutx", apiStatus: "ok", exercises: exercises };
        }
        // WorkoutX knows no exercise with this name, so wger is tried next
        apiStatus = "no_match";
    } catch (error) {
        console.log("Could not use the WorkoutX API: " + error.message);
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

    // Of all the matches that have a picture, the one with the shortest name is the closest to what we asked
    let best = null;
    for (let i = 0; i < result.exercises.length; i++) {
        const exercise = result.exercises[i];
        if (exercise.image && (best === null || exercise.name.length < best.name.length)) {
            best = exercise;
        }
    }
    if (best === null) {
        return null;
    }
    return best.image;
}

module.exports = { searchExercises, findImageByName, downloadGif, isGifId };
