const nodemailer = require("nodemailer");

const emailSubject = "Your FitTrack password reset code";

function makeEmailText(code) {
    return "Your FitTrack password reset code is: " + code + "\n\nThe code works for 10 minutes. If you did not ask for it, you can ignore this email.";
}

// Way 1: Brevo (https://www.brevo.com). It sends the email over normal HTTPS,
// so it also works on hosts that block the Gmail mail ports (like Render's free plan).
async function sendWithBrevo(toEmail, code) {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
            "api-key": process.env.BREVO_API_KEY,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            sender: { name: "FitTrack", email: process.env.EMAIL_FROM || process.env.EMAIL_USER },
            to: [{ email: toEmail }],
            subject: emailSubject,
            textContent: makeEmailText(code)
        }),
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        throw new Error("Brevo answered with status " + response.status + ": " + (await response.text()));
    }
}

// Way 2: Gmail with an App Password. The short time limits make it fail fast
// instead of freezing when the host does not allow mail connections.
async function sendWithGmail(toEmail, code) {
    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_APP_PASSWORD },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000
    });

    await transporter.sendMail({
        from: '"FitTrack" <' + process.env.EMAIL_USER + ">",
        to: toEmail,
        subject: emailSubject,
        text: makeEmailText(code)
    });
}

// Sends the 6-digit password reset code to the user's email.
// Brevo is used when BREVO_API_KEY is set, otherwise Gmail (EMAIL_USER and EMAIL_APP_PASSWORD).
async function sendResetCode(toEmail, code) {
    if (process.env.BREVO_API_KEY) {
        await sendWithBrevo(toEmail, code);
        return;
    }

    if (process.env.EMAIL_USER && process.env.EMAIL_APP_PASSWORD) {
        await sendWithGmail(toEmail, code);
        return;
    }

    // No email account in .env: show the code in the server window so the page can still be tested
    console.log("No email account is set in .env, so no email was sent.");
    console.log("Password reset code for " + toEmail + ": " + code);
}

module.exports = { sendResetCode };
