// Smoke test: Progress, BMI, dashboard and profile
//
// How to run (the server must already be running, ideally with a TEST database):
//     node tests/smoke_progress_dashboard.js http://localhost:3000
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
    let r = await call("GET", "/api/weights");
    check("weights need a login -> 401", r.status === 401);
    r = await call("GET", "/api/dashboard");
    check("dashboard needs a login -> 401", r.status === 401);

    await createAndLoginTestUser();

    // Weight tracking
    r = await call("GET", "/api/weights");
    check("no weights yet", r.status === 200 && r.data.records.length === 0 && r.data.stats === null);
    r = await call("POST", "/api/weights", { weight: "abc" });
    check("weight that is not a number -> 400", r.status === 400);
    r = await call("POST", "/api/weights", { weight: 5 });
    check("weight out of range -> 400", r.status === 400);
    r = await call("POST", "/api/weights", { weight: 80 });
    check("add a weight -> 201", r.status === 201);
    r = await call("GET", "/api/weights");
    check("the weight is listed with stats", r.status === 200 && r.data.records.length === 1 && r.data.stats.current === 80);
    const weightId = r.data.records[0].id;

    // BMI
    r = await call("GET", "/api/bmi");
    check("BMI uses the profile height and the latest weight", r.status === 200 && r.data.heightCm === 170 && r.data.bmi > 27 && r.data.bmi < 28);
    r = await call("POST", "/api/bmi", { height: 180, weight: 81 });
    check("BMI calculator (180 cm, 81 kg = 25)", r.status === 200 && r.data.bmi === 25);
    r = await call("POST", "/api/bmi", { height: 10, weight: 81 });
    check("BMI with a bad height -> 400", r.status === 400);

    // Profile and settings
    r = await call("GET", "/api/profile");
    check("profile has name, email, height, settings", r.status === 200 && r.data.fullName === "Smoke Tester" && r.data.settings.theme === "dark");
    r = await call("PUT", "/api/profile", { fullName: "New Name", heightCm: 175 });
    check("update the profile -> 200", r.status === 200);
    r = await call("PUT", "/api/profile", { fullName: "", heightCm: 175 });
    check("profile without a name -> 400", r.status === 400);
    r = await call("PUT", "/api/settings", { theme: "purple" });
    check("settings with a bad theme -> 400", r.status === 400);
    r = await call("PUT", "/api/settings", { theme: "light", dailyCalorieGoal: 2500 });
    check("save settings -> 200", r.status === 200);
    r = await call("GET", "/api/settings");
    check("settings were saved", r.data.theme === "light" && r.data.dailyCalorieGoal === 2500);

    // Dashboard
    r = await call("GET", "/api/dashboard");
    check("dashboard returns the main numbers", r.status === 200 && r.data.fullName === "New Name" && r.data.currentWeight === 80 && r.data.calories.goal === 2500);
    check("dashboard lists recent activity", Array.isArray(r.data.recentActivity));

    // Ownership
    const firstCookie = cookie;
    cookie = "";
    await createAndLoginTestUser();
    r = await call("GET", "/api/weights");
    check("another user sees no weights", r.status === 200 && r.data.records.length === 0);
    r = await call("DELETE", "/api/weights/" + weightId);
    check("another user cannot delete my weight -> 404", r.status === 404);

    cookie = firstCookie;
    r = await call("DELETE", "/api/weights/" + weightId);
    check("delete my own weight -> 200", r.status === 200);
}

run().then(function () {
    console.log("\nPassed: " + passed + "   Failed: " + failed);
    process.exit(failed === 0 ? 0 : 1);
}).catch(function (error) {
    console.log("The test could not run: " + error.message);
    process.exit(1);
});
