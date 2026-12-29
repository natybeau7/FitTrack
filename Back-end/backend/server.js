require("dotenv").config();

// Slow servers (like the USDA one) need more than the default 250 ms to connect
require("net").setDefaultAutoSelectFamilyAttemptTimeout(3000);

const express = require("express");
const path = require("path");
const fs = require("fs");
const session = require("express-session");
const database = require("./config/database");
const authMiddleware = require("./middleware/authMiddleware");
const authRoutes = require("./routes/authRoutes");
const workoutRoutes = require("./routes/workoutRoutes");
const progressRoutes = require("./routes/progressRoutes");
const nutritionRoutes = require("./routes/nutritionRoutes");
const profileRoutes = require("./routes/profileRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const workoutController = require("./controllers/workoutController");

const app = express();

// The frontend files (HTML, CSS, js) are in a "Front-end" folder. On GitHub it is next to "Back-end":
//   Front-end/   and   Back-end/backend/server.js
// The server checks these places in order and uses the first one that exists.
const frontendPlaces = [
    path.join(__dirname, "..", "..", "Front-end"),
    path.join(__dirname, "..", "Front-end"),
    path.join(__dirname, "..")
];
let projectFolder = frontendPlaces[frontendPlaces.length - 1];
for (let i = 0; i < frontendPlaces.length; i++) {
    if (fs.existsSync(frontendPlaces[i])) {
        projectFolder = frontendPlaces[i];
        break;
    }
}

// Do not tell visitors which software the server uses
app.disable("x-powered-by");

app.use(express.json());

// On the hosting site (NODE_ENV=production) the server sits behind a proxy that handles https.
// "trust proxy" lets Express see the original https request, so the secure cookie works.
const isProduction = process.env.NODE_ENV === "production";
if (isProduction) {
    app.set("trust proxy", 1);
}

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax", secure: isProduction ? "auto" : false }
}));

// Only these folders are public. The backend folder and .git are never served.
app.use("/CSS", express.static(path.join(projectFolder, "CSS")));
app.use("/js", express.static(path.join(projectFolder, "js")));
app.use("/image", express.static(path.join(projectFolder, "image")));

// Pages that anyone can open
app.get("/", function (req, res) {
    res.sendFile(path.join(projectFolder, "index.html"));
});
app.get("/index.html", function (req, res) {
    res.sendFile(path.join(projectFolder, "index.html"));
});

// Login and register: a user who is already logged in goes to the dashboard
const loginPages = ["login", "register", "forgot-password"];

for (let i = 0; i < loginPages.length; i++) {
    const pageName = loginPages[i];
    app.get("/" + pageName + ".html", function (req, res) {
        if (req.session.userId) {
            return res.redirect("/dashboard.html");
        }
        res.sendFile(path.join(projectFolder, pageName + ".html"));
    });
}

// Every other page in the project folder (dashboard.html, add-meal.html, ...) is private.
// New pages work automatically. Only letters, numbers and "-" are allowed in the name.
app.get(/^\/([a-z0-9-]+)\.html$/, authMiddleware.requirePageLogin, function (req, res) {
    const pageName = req.params[0];
    res.sendFile(path.join(projectFolder, pageName + ".html"), function (error) {
        if (error && !res.headersSent) {
            res.status(404).send("Page not found.");
        }
    });
});

app.use("/api/auth", authRoutes);
app.use("/api", workoutRoutes);
app.use("/api", progressRoutes);
app.use("/api", nutritionRoutes);
app.use("/api", profileRoutes);
app.use("/api", dashboardRoutes);

// Used to check that the server and database are working
app.get("/api/health", async function (req, res) {
    try {
        const db = database.getPool();
        const [rows] = await db.query("SELECT COUNT(*) AS plans FROM workout_plans");
        res.json({ status: "ok", workoutPlans: rows[0].plans });
    } catch (error) {
        console.log(error);
        res.status(500).json({ status: "error" });
    }
});

// Unknown API addresses
app.use("/api", function (req, res) {
    res.status(404).json({ message: "Not found." });
});

// Any other error: send a short message, never the details
app.use(function (error, req, res, next) {
    console.log(error.message);

    if (error.status === 400) {
        return res.status(400).json({ message: "The request could not be read." });
    }
    res.status(500).json({ message: "Something went wrong. Please try again." });
});

async function startServer() {
    if (!process.env.SESSION_SECRET) {
        console.log("Could not start FitTrack: SESSION_SECRET is missing in the .env file.");
        process.exit(1);
    }

    try {
        await database.setupDatabase();
        const port = process.env.PORT || 3000;
        app.listen(port, function (error) {
            if (error) {
                console.log("Could not start FitTrack: " + error.message);
                process.exit(1);
            }
            console.log("FitTrack is running at http://localhost:" + port);

            // Looks for exercise pictures in the background (the server does not wait for it)
            workoutController.fillMissingImages();
        });
    } catch (error) {
        console.log("Could not start FitTrack: " + error.message);
        process.exit(1);
    }
}

startServer();
