// Smoke test: Nutrition management
//
// How to run (the server must already be running, ideally with a TEST database):
//     node tests/smoke_nutrition.js http://localhost:3000
//
// It creates a new test user each time, so use a test database (DB_NAME=fittrack_test in your .env).
// Every line prints PASS or FAIL. The script ends with the number of failures.

const baseUrl = process.argv[2] || "http://localhost:3000";
let cookie = "";
let passed = 0;
let failed = 0;

// Sends one request and returns { status, data }. The login cookie is remembered.
async function call(method, path, body) {
    const options = { method: method, headers: { "Content-Type": "application/json" } };
    if (cookie !== "") {
        options.headers.Cookie = cookie;
    }
    if (body !== undefined) {
        options.body = JSON.stringify(body);
    }
    const response = await fetch(baseUrl + path, options);
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) {
        cookie = setCookie.split(";")[0];
    }
    let data = null;
    try {
        data = await response.json();
    } catch (error) {
        data = null;
    }
    return { status: response.status, data: data };
}

function check(name, condition) {
    if (condition) {
        passed++;
        console.log("PASS  " + name);
    } else {
        failed++;
        console.log("FAIL  " + name);
    }
}

// Creates a new user and logs in. Returns the email used.
async function createAndLoginTestUser() {
    const email = "smoke" + Date.now() + Math.floor(Math.random() * 1000) + "@test.com";
    await call("POST", "/api/auth/register", { fullname: "Smoke Tester", email: email, height: 170, password: "Passw0rd!x" });
    await call("POST", "/api/auth/login", { email: email, password: "Passw0rd!x" });
    return email;
}

async function run() {
    let r = await call("GET", "/api/meals");
    check("meals need a login -> 401", r.status === 401);

    await createAndLoginTestUser();

    r = await call("GET", "/api/meals");
    check("today starts empty", r.status === 200 && r.data.meals.length === 0 && r.data.totalCalories === 0);
    check("a default daily goal is returned", r.data.dailyGoal > 0);

    r = await call("POST", "/api/meals", { name: "", type: "lunch", calories: 300 });
    check("meal without a name -> 400", r.status === 400);
    r = await call("POST", "/api/meals", { name: "Rice", type: "brunch", calories: 300 });
    check("meal with a wrong type -> 400", r.status === 400);
    r = await call("POST", "/api/meals", { name: "Rice", type: "lunch", calories: 0 });
    check("meal with 0 calories -> 400", r.status === 400);

    r = await call("POST", "/api/meals", { name: "Rice", type: "lunch", calories: 300, protein: 6, carbs: 60, fat: 1, serving: "1 cup", foodSource: "manual" });
    check("add a meal -> 201", r.status === 201);
    r = await call("POST", "/api/meals", { name: "Toast", type: "breakfast", calories: 120 });
    check("add a meal without macros -> 201", r.status === 201);

    r = await call("GET", "/api/meals");
    check("totals add up (300 + 120)", r.status === 200 && r.data.totalCalories === 420 && r.data.meals.length === 2);
    check("macro totals are returned", r.data.totals.protein === 6 && r.data.totals.carbs === 60);
    check("remaining = goal - total", r.data.remaining === r.data.dailyGoal - 420);
    const mealId = r.data.meals[0].id;

    r = await call("GET", "/api/meals/history");
    check("history returns a list", r.status === 200 && Array.isArray(r.data));

    r = await call("GET", "/api/foods/search?term=a");
    check("food search with 1 letter -> 400", r.status === 400);

    r = await call("GET", "/api/foods/search?term=injera");
    check("food search finds local foods (works without internet)", r.status === 200 && r.data.foods.length > 0 && r.data.usdaStatus !== undefined);

    r = await call("GET", "/api/foods/usda/abc/portions");
    check("portions with a bad id -> 400", r.status === 400);

    // Ownership
    const firstCookie = cookie;
    cookie = "";
    await createAndLoginTestUser();
    r = await call("GET", "/api/meals");
    check("another user sees no meals", r.status === 200 && r.data.meals.length === 0);
    r = await call("DELETE", "/api/meals/" + mealId);
    check("another user cannot delete my meal -> 404", r.status === 404);

    cookie = firstCookie;
    r = await call("DELETE", "/api/meals/" + mealId);
    check("delete my own meal -> 200", r.status === 200);
    r = await call("GET", "/api/meals");
    check("totals update after delete", r.data.meals.length === 1 && r.data.totalCalories === 120);
}

run().then(function () {
    console.log("\nPassed: " + passed + "   Failed: " + failed);
    process.exit(failed === 0 ? 0 : 1);
}).catch(function (error) {
    console.log("The test could not run: " + error.message);
    process.exit(1);
});
