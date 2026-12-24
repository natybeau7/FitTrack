// For API requests: send an error if the user is not logged in
function requireLogin(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({ message: "Please log in first." });
    }
    next();
}

// For pages: send the user to the login page if not logged in
function requirePageLogin(req, res, next) {
    if (!req.session.userId) {
        return res.redirect("/login.html");
    }
    next();
}

module.exports = { requireLogin, requirePageLogin };
