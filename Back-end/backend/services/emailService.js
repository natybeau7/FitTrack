// Sends the 6-digit password reset code with Mailjet (https://www.mailjet.com).
// It works over normal HTTPS, and you only have to verify one sender email address.
// The keys are set in the .env file: MAILJET_API_KEY, MAILJET_SECRET_KEY and EMAIL_FROM.
async function sendResetCode(toEmail, code) {
    // No Mailjet keys in .env: show the code in the server window so the page can still be tested
    if (!process.env.MAILJET_API_KEY || !process.env.MAILJET_SECRET_KEY) {
        console.log("No Mailjet keys are set in .env, so no email was sent.");
        console.log("Password reset code for " + toEmail + ": " + code);
        return;
    }

    const login = process.env.MAILJET_API_KEY + ":" + process.env.MAILJET_SECRET_KEY;
    const message = "Your FitTrack password reset code is: " + code + "\n\nThe code works for 10 minutes. If you did not ask for it, you can ignore this email.";

    const response = await fetch("https://api.mailjet.com/v3.1/send", {
        method: "POST",
        headers: {
            "Authorization": "Basic " + Buffer.from(login).toString("base64"),
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            Messages: [{
                From: { Email: process.env.EMAIL_FROM, Name: "FitTrack" },
                To: [{ Email: toEmail }],
                Subject: "Your FitTrack password reset code",
                TextPart: message
            }]
        }),
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        throw new Error("Mailjet answered with status " + response.status + ": " + (await response.text()));
    }
}

module.exports = { sendResetCode };
