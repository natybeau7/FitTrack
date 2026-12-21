const currentWeightEl = document.getElementById("current-weight");
const startingWeightEl = document.getElementById("starting-weight");
const weightLostEl = document.getElementById("weight-lost");
const weightHistoryList = document.getElementById("weight-history-list");

const weightFormBox = document.getElementById("weight-form-box");
const weightForm = document.getElementById("weight-form");
const newWeightInput = document.getElementById("new-weight");
const weightMessage = document.getElementById("weight-message");

let weightRecords = [];

function loadWeights() {
    let saved = localStorage.getItem("fittrack_weights");
    if (saved) {
        weightRecords = JSON.parse(saved);
    } else {
        weightRecords = [];
    }
    renderWeights();
}

function saveWeights() {
    localStorage.setItem("fittrack_weights", JSON.stringify(weightRecords));
}

function toggleWeightForm() {
    weightFormBox.classList.toggle("show");
    weightMessage.textContent = "";
    weightMessage.className = "form-message";
}

function renderWeights() {
    if (weightRecords.length === 0) {
        currentWeightEl.textContent = "-- kg";
        startingWeightEl.textContent = "-- kg";
        weightLostEl.textContent = "0 kg";
        weightHistoryList.innerHTML = "<p>No weight records yet. Click \"Record New Weight\" to add one.</p>";
        return;
    }

    // Most recent record is first in array; starting record is last
    let current = weightRecords[0].weight;
    let starting = weightRecords[weightRecords.length - 1].weight;
    let difference = starting - current;

    currentWeightEl.textContent = current.toFixed(1) + " kg";
    startingWeightEl.textContent = starting.toFixed(1) + " kg";

    if (difference > 0) {
        weightLostEl.textContent = difference.toFixed(1) + " kg lost";
    } else if (difference < 0) {
        weightLostEl.textContent = Math.abs(difference).toFixed(1) + " kg gained";
    } else {
        weightLostEl.textContent = "0 kg";
    }

    weightHistoryList.innerHTML = "";
    for (let i = 0; i < weightRecords.length; i++) {
        let item = weightRecords[i];
        let p = document.createElement("p");
        p.textContent = item.date + " — " + item.weight.toFixed(1) + " kg";
        weightHistoryList.appendChild(p);
    }

    // Update lightweight CSS bar visualization if present
    let trendEl = document.getElementById("weight-trend-bars");
    if (trendEl) {
        let recent = weightRecords.slice(0, 6).reverse();
        if (recent.length > 0) {
            trendEl.style.display = "flex";
            trendEl.innerHTML = "";
            let weightsOnly = recent.map(function (r) { return r.weight; });
            let minW = Math.min.apply(null, weightsOnly);
            let maxW = Math.max.apply(null, weightsOnly);
            let span = maxW - minW || 1;
            for (let j = 0; j < recent.length; j++) {
                let pct = 35 + ((recent[j].weight - minW) / span) * 60;
                let col = document.createElement("div");
                col.className = "weight-bar-col";
                col.innerHTML =
                    '<div class="weight-bar-fill" style="height:' + pct.toFixed(0) + '%;"></div>' +
                    '<span class="weight-bar-label">' + recent[j].weight.toFixed(1) + "</span>";
                trendEl.appendChild(col);
            }
        } else {
            trendEl.style.display = "none";
        }
    }
}

weightForm.onsubmit = function () {
    let weightValue = Number(newWeightInput.value);
    weightMessage.className = "form-message";

    if (!newWeightInput.value || isNaN(weightValue) || weightValue <= 0) {
        weightMessage.textContent = "Please enter a valid weight greater than 0.";
        weightMessage.classList.add("error-message");
        return false;
    }

    let today = new Date();
    let formattedDate = today.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric"
    });

    weightRecords.unshift({
        weight: weightValue,
        date: formattedDate
    });

    saveWeights();
    renderWeights();

    if (typeof addRecentActivity === "function") {
        addRecentActivity("Recorded Weight", "Current weight: " + weightValue.toFixed(1) + " kg");
    }

    newWeightInput.value = "";
    weightMessage.textContent = "Weight recorded successfully!";
    weightMessage.classList.add("success-message");

    return false;
};

loadWeights();
