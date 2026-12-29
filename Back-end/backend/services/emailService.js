const nodemailer = require("nodemailer");

const emailSubject = "Your FitTrack password reset code";

function makeEmailText(code) {
    return "Your FitTrack password reset code is: " + code + "\n\nThe code works for 10 minutes. If you did not ask for it, you can ignore this email.";
}

// Way 1: Resend (https://resend.com), also over HTTPS. Without a verified domain of your own,
// it can only send to the email address you signed up with (good enough for a demo).
async function sendWithResend(toEmail, code) {
    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            "Authorization": "Bearer " + process.env.RESEND_API_KEY,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            from: process.env.EMAIL_FROM || "FitTrack <onboarding@resend.dev>",
            to: [toEmail],
            subject: emailSubject,
            text: makeEmailText(code)
        }),
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        throw new Error("Resend answered with status " + response.status + ": " + (await response.text()));
    }
}

// Way 2: Mailjet (https://www.mailjet.com). You only verify one sender email address, no domain needed.
async function sendWithMailjet(toEmail, code) {
    const login = process.env.MAILJET_API_KEY + ":" + process.env.MAILJET_SECRET_KEY;

    const response = await fetch("https://api.mailjet.com/v3.1/send", {
        method: "POST",
        headers: {
            "Authorization": "Basic " + Buffer.from(login).toString("base64"),
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            Messages: [{
                From: { Email: process.env.EMAIL_FROM || process.env.EMAIL_USER, Name: "FitTrack" },
                To: [{ Email: toEmail }],
                Subject: emailSubject,
                TextPart: makeEmailText(code)
            }]
        }),
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        throw new Error("Mailjet answered with status " + response.status + ": " + (await response.text()));
    }
}

// Way 3: Brevo (https://www.brevo.com). It sends the email over normal HTTPS,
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

// Way 4: Gmail with an App Password. The short time limits make it fail fast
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
// Resend is used when RESEND_API_KEY is set, then Mailjet, then Brevo,
// otherwise Gmail (EMAIL_USER and EMAIL_APP_PASSWORD).
async function sendResetCode(toEmail, code) {
    if (process.env.RESEND_API_KEY) {
        await sendWithResend(toEmail, code);
        return;
    }

    if (process.env.MAILJET_API_KEY && process.env.MAILJET_SECRET_KEY) {
        await sendWithMailjet(toEmail, code);
        return;
    }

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
