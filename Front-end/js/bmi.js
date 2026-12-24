const bmiForm = document.getElementById("bmi-form");
const heightInput = document.getElementById("height");
const weightInput = document.getElementById("weight");

const bmiValue = document.getElementById("bmi-value");
const bmiCategory = document.getElementById("bmi-category");
const bmiMessage = document.getElementById("bmi-message");

function loadSavedBMI() {
    let saved = localStorage.getItem("fittrack_bmi");
    if (saved) {
        let data = JSON.parse(saved);
        bmiValue.textContent = data.value;
        bmiCategory.textContent = data.category;
        if (data.height) {
            heightInput.value = data.height;
        }
        if (data.weight) {
            weightInput.value = data.weight;
        }
    }
}

bmiForm.onsubmit = function () {
    const height = Number(heightInput.value);
    const weight = Number(weightInput.value);

    bmiMessage.className = "form-message";

    if (!heightInput.value || !weightInput.value) {
        bmiMessage.textContent = "Please enter both height and weight.";
        bmiMessage.classList.add("error-message");
        return false;
    }

    if (isNaN(height) || isNaN(weight) || height <= 0 || weight <= 0) {
        bmiMessage.textContent = "Height and weight must be positive numbers.";
        bmiMessage.classList.add("error-message");
        return false;
    }

    if (height < 50 || height > 300) {
        bmiMessage.textContent = "Please enter a valid height in centimeters (50 - 300 cm).";
        bmiMessage.classList.add("error-message");
        return false;
    }

    const heightInMeters = height / 100;
    const bmi = weight / (heightInMeters * heightInMeters);
    const roundedBMI = bmi.toFixed(1);

    let category = "";
    if (bmi < 18.5) {
        category = "Underweight";
    } else if (bmi < 25) {
        category = "Normal weight";
    } else if (bmi < 30) {
        category = "Overweight";
    } else {
        category = "Obesity";
    }

    bmiValue.textContent = roundedBMI;
    bmiCategory.textContent = category;
    bmiMessage.textContent = "BMI calculated and saved.";
    bmiMessage.classList.add("success-message");

    let bmiData = {
        value: roundedBMI,
        category: category,
        height: height,
        weight: weight
    };
    localStorage.setItem("fittrack_bmi", JSON.stringify(bmiData));

    if (typeof addRecentActivity === "function") {
        addRecentActivity("Calculated BMI", "BMI: " + roundedBMI + " (" + category + ")");
    }

    return false;
};

loadSavedBMI();
