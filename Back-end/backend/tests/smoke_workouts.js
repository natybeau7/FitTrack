// Smoke test: Workout management
//
// How to run (the server must already be running, ideally with a TEST database):
//     node tests/smoke_workouts.js http://localhost:3000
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
    let r = await call("GET", "/api/plans");
    check("plans need a login -> 401", r.status === 401);

    await createAndLoginTestUser();

    r = await call("GET", "/api/plans");
    check("list plans -> built-in plans are returned", r.status === 200 && r.data.length >= 4);
    const builtInId = r.data[0].id;

    r = await call("GET", "/api/plans/" + builtInId);
    check("one plan has exercises", r.status === 200 && r.data.exercises.length > 0 && r.data.exercises[0].sets !== undefined);

    r = await call("GET", "/api/plans/999999");
    check("unknown plan -> 404", r.status === 404);

    r = await call("POST", "/api/plans", { name: "", daysPerWeek: 3, exercises: [] });
    check("create a plan without a name -> 400", r.status === 400);

    const myPlan = {
        name: "Smoke Plan", description: "test", daysPerWeek: 3,
        exercises: [{ name: "Push-ups", sets: 3, repsOrDuration: "Repetitions: 10", muscleGroup: "Chest", equipment: "None", instructions: "Keep your back straight." }]
    };
    r = await call("POST", "/api/plans", myPlan);
    check("create a custom plan -> 201", r.status === 201 && r.data.id > 0);
    const myPlanId = r.data.id;

    r = await call("GET", "/api/plans/" + myPlanId);
    check("the custom plan can be read back", r.status === 200 && r.data.isCustom === true && r.data.exercises.length === 1);

    r = await call("POST", "/api/workout-logs", { planId: myPlanId });
    check("complete a workout -> 201", r.status === 201 && r.data.totalWorkouts === 1);

    r = await call("POST", "/api/workout-logs", {});
    check("complete a workout without a plan -> 400", r.status === 400);

    r = await call("GET", "/api/workout-logs");
    check("history shows the workout", r.status === 200 && r.data.totalWorkouts === 1 && r.data.logs[0].planName === "Smoke Plan");

    r = await call("GET", "/api/exercises/search?term=a");
    check("search with 1 letter -> 400", r.status === 400);

    r = await call("GET", "/api/exercises/search?term=push");
    check("search returns an exercise list (any source)", r.status === 200 && Array.isArray(r.data.exercises) && r.data.source !== undefined);

    // Ownership: a second user must not see or delete the first user's plan
    const firstCookie = cookie;
    cookie = "";
    await createAndLoginTestUser();
    r = await call("GET", "/api/plans/" + myPlanId);
    check("another user cannot read my custom plan -> 404", r.status === 404);
    r = await call("DELETE", "/api/plans/" + myPlanId);
    check("another user cannot delete my plan -> 404", r.status === 404);
    r = await call("POST", "/api/workout-logs", { planId: myPlanId });
    check("another user cannot log my plan -> 404", r.status === 404);
    r = await call("GET", "/api/workout-logs");
    check("another user has an empty history", r.status === 200 && r.data.totalWorkouts === 0);

    cookie = firstCookie;
    r = await call("DELETE", "/api/plans/" + builtInId);
    check("built-in plans cannot be deleted", r.status === 404 || r.status === 403);
    r = await call("DELETE", "/api/plans/" + myPlanId);
    check("delete my own plan -> 200", r.status === 200);
}

run().then(function () {
    console.log("\nPassed: " + passed + "   Failed: " + failed);
    process.exit(failed === 0 ? 0 : 1);
}).catch(function (error) {
    console.log("The test could not run: " + error.message);
    process.exit(1);
});
