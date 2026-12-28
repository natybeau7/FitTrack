const nodemailer = require("nodemailer");

// Sends the 6-digit password reset code to the user's email.
// The email account is set in the .env file (EMAIL_USER and EMAIL_APP_PASSWORD).
async function sendResetCode(toEmail, code) {
    const emailUser = process.env.EMAIL_USER;
    const emailPassword = process.env.EMAIL_APP_PASSWORD;

    // No email account in .env: show the code in the server window so the page can still be tested
    if (!emailUser || !emailPassword) {
        console.log("EMAIL_USER is not set in .env, so no email was sent.");
        console.log("Password reset code for " + toEmail + ": " + code);
        return;
    }

    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: emailUser, pass: emailPassword }
    });

    await transporter.sendMail({
        from: '"FitTrack" <' + emailUser + ">",
        to: toEmail,
        subject: "Your FitTrack password reset code",
        text: "Your FitTrack password reset code is: " + code + "\n\nThe code works for 10 minutes. If you did not ask for it, you can ignore this email."
    });
}

module.exports = { sendResetCode };
