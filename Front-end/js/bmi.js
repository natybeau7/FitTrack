const bmiForm = document.getElementById("bmi-form");
const heightInput = document.getElementById("height");
const weightInput = document.getElementById("weight");

const bmiValue = document.getElementById("bmi-value");
const bmiCategory = document.getElementById("bmi-category");
const bmiMessage = document.getElementById("bmi-message");

function showBmiMessage(text, isSuccess) {
    bmiMessage.textContent = text;
    bmiMessage.className = "form-message " + (isSuccess ? "success-message" : "error-message");
}

// Fills the form with the saved height and the latest weight, and shows the BMI
async function loadSavedBMI() {
    try {
        let response = await fetch("/api/bmi");
        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }
        let data = await response.json();

        heightInput.value = data.heightCm;

        if (data.bmi !== null) {
            weightInput.value = data.weightKg;
            bmiValue.textContent = data.bmi.toFixed(1);
            bmiCategory.textContent = data.category;
            showBmiMessage("Calculated from your saved height and latest recorded weight.", true);
        } else {
            bmiCategory.textContent = "Enter your weight (or record one on the Progress page) to calculate BMI.";
        }
    } catch (error) {
        showBmiMessage("Could not load your saved measurements.", false);
    }
}

async function calculateBmi(height, weight) {
    try {
        let response = await fetch("/api/bmi", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ height: height, weight: weight })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        let result = await response.json();
        if (!response.ok) {
            showBmiMessage(result.message, false);
            return;
        }

        bmiValue.textContent = result.bmi.toFixed(1);
        bmiCategory.textContent = result.category;
        showBmiMessage("BMI calculated.", true);
    } catch (error) {
        showBmiMessage("Could not reach the server. Please try again.", false);
    }
}

bmiForm.onsubmit = function () {
    const height = Number(heightInput.value);
    const weight = Number(weightInput.value);

    if (!heightInput.value || !weightInput.value) {
        showBmiMessage("Please enter both height and weight.", false);
        return false;
    }

    if (isNaN(height) || isNaN(weight) || height <= 0 || weight <= 0) {
        showBmiMessage("Height and weight must be positive numbers.", false);
        return false;
    }

    if (height < 50 || height > 300) {
        showBmiMessage("Please enter a valid height in centimeters (50 - 300 cm).", false);
        return false;
    }

    calculateBmi(height, weight);
    return false;
};

loadSavedBMI();
