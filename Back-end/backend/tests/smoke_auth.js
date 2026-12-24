// Smoke test: Authentication and user management
//
// How to run (the server must already be running, ideally with a TEST database):
//     node tests/smoke_auth.js http://localhost:3000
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
    const email = "smoke" + Date.now() + "@test.com";
    const goodUser = { fullname: "Smoke Tester", email: email, height: 170, password: "Passw0rd!x" };

    let r = await call("POST", "/api/auth/register", { email: email });
    check("register with missing fields -> 400", r.status === 400);

    r = await call("POST", "/api/auth/register", { fullname: "A", email: "not-an-email", height: 170, password: "Passw0rd!x" });
    check("register with a bad email -> 400", r.status === 400);

    r = await call("POST", "/api/auth/register", { fullname: "A", email: email, height: 170, password: "short" });
    check("register with a short password -> 400", r.status === 400);

    r = await call("POST", "/api/auth/register", goodUser);
    check("register a new user -> 201", r.status === 201);

    r = await call("POST", "/api/auth/register", goodUser);
    check("register the same email again -> 409", r.status === 409);

    r = await call("GET", "/api/auth/me");
    check("/me before login -> 401", r.status === 401);

    r = await call("POST", "/api/auth/login", { email: email, password: "wrong-password" });
    check("login with a wrong password -> 401", r.status === 401);

    r = await call("POST", "/api/auth/login", { email: email, password: "Passw0rd!x" });
    check("login with the right password -> 200", r.status === 200);

    r = await call("GET", "/api/auth/me");
    check("/me after login returns the user", r.status === 200 && r.data.email === email && r.data.password === undefined);

    r = await call("GET", "/api/settings");
    check("registration created the default settings row", r.status === 200 && r.data.theme === "dark");

    r = await call("POST", "/api/auth/logout");
    check("logout -> 200", r.status === 200);

    r = await call("GET", "/api/auth/me");
    check("/me after logout -> 401", r.status === 401);

    r = await call("GET", "/api/plans");
    check("a protected route after logout -> 401", r.status === 401);
}

run().then(function () {
    console.log("\nPassed: " + passed + "   Failed: " + failed);
    process.exit(failed === 0 ? 0 : 1);
}).catch(function (error) {
    console.log("The test could not run: " + error.message);
    process.exit(1);
});
