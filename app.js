const STORAGE_KEY = "cadencelock_profile_v1";

const enrollForm = document.getElementById("enroll-form");
const enrollPhraseInput = document.getElementById("enroll-phrase");
const enrollInput = document.getElementById("enroll-input");
const enrollStepEl = document.getElementById("enroll-step");
const enrollStatus = document.getElementById("enroll-status");
const enrollBadge = document.getElementById("enroll-badge");
const resetProfileBtn = document.getElementById("reset-profile");

const verifyForm = document.getElementById("verify-form");
const verifyInput = document.getElementById("verify-input");
const verifyBtn = document.getElementById("verify-btn");
const verifyResult = document.getElementById("verify-result");
const toleranceSlider = document.getElementById("tolerance-slider");
const toleranceVal = document.getElementById("tolerance-val");
const minScoreVal = document.getElementById("min-score-val");
const normalizedCheckbox = document.getElementById("normalized-mode");
const cadenceBars = document.getElementById("cadence-bars");
const historyList = document.getElementById("history-list");

let enrollSamples = [];
let enrollTimestamps = [];
let verifyTimestamps = [];
let attemptHistory = [];
let profile = JSON.parse(localStorage.getItem(STORAGE_KEY)) || null;

function attachKeystrokeTracker(inputEl, getTimestamps, setTimestamps, onLiveUpdate) {
  inputEl.addEventListener("paste", (e) => e.preventDefault());

  inputEl.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    if (["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab", "Enter"].includes(e.key)) return;

    const currentTimes = getTimestamps();

    if (e.key === "Backspace") {
      if (inputEl.selectionStart === 0 && inputEl.selectionEnd === inputEl.value.length) {
        setTimestamps([]);
      } else {
        currentTimes.pop();
        setTimestamps(currentTimes);
      }
      if (onLiveUpdate) onLiveUpdate();
      return;
    }

    if (e.key.length === 1) {
      if (inputEl.value.length === 0) currentTimes.length = 0;
      currentTimes.push(performance.now());
      setTimestamps(currentTimes);
      if (onLiveUpdate) onLiveUpdate();
    }
  });

  inputEl.addEventListener("input", () => {
    if (inputEl.value.length === 0) {
      setTimestamps([]);
      if (onLiveUpdate) onLiveUpdate();
    }
  });
}

function getIntervals(timestamps) {
  const deltas = [];
  for (let i = 1; i < timestamps.length; i++) {
    deltas.push(timestamps[i] - timestamps[i - 1]);
  }
  return deltas;
}

function normalizeIntervals(deltas) {
  const total = deltas.reduce((sum, val) => sum + val, 0) || 1;
  return deltas.map((d) => d / total);
}

function computeSimilarity(expectedDeltas, actualDeltas, toleranceMs, isNormalized) {
  if (expectedDeltas.length !== actualDeltas.length || expectedDeltas.length === 0) return 0;

  if (isNormalized) {
    const expNorm = normalizeIntervals(expectedDeltas);
    const actNorm = normalizeIntervals(actualDeltas);
    const ratioTol = toleranceMs / 400;
    let totalScore = 0;
    for (let i = 0; i < expNorm.length; i++) {
      const diff = Math.abs(expNorm[i] - actNorm[i]);
      const charScore = Math.max(0, 1 - diff / ratioTol);
      totalScore += charScore;
    }
    return Math.round((totalScore / expNorm.length) * 100);
  }

  let totalScore = 0;
  for (let i = 0; i < expectedDeltas.length; i++) {
    const diff = Math.abs(expectedDeltas[i] - actualDeltas[i]);
    const charScore = Math.max(0, 1 - diff / toleranceMs);
    totalScore += charScore;
  }
  return Math.round((totalScore / expectedDeltas.length) * 100);
}

function renderCadenceBars(phrase, expectedDeltas, actualDeltas = []) {
  cadenceBars.innerHTML = "";
  if (!expectedDeltas || expectedDeltas.length === 0) return;

  const maxVal = Math.max(...expectedDeltas, ...actualDeltas, 300);

  expectedDeltas.forEach((exp, idx) => {
    const act = actualDeltas[idx] || 0;
    const pairLabel = `${phrase[idx]} → ${phrase[idx + 1]}`;
    const expPct = Math.min(100, (exp / maxVal) * 100);
    const actPct = Math.min(100, (act / maxVal) * 100);

    const row = document.createElement("div");
    row.className = "bar-row";
    row.innerHTML = `
      <span>${pairLabel}</span>
      <div class="bar-tracks">
        <div class="bar expected" style="width:${expPct}%" title="Expected: ${Math.round(exp)}ms"></div>
        <div class="bar actual" style="width:${actPct}%" title="Actual: ${Math.round(act)}ms"></div>
      </div>
    `;
    cadenceBars.appendChild(row);
  });
}

attachKeystrokeTracker(
  enrollInput,
  () => enrollTimestamps,
  (val) => (enrollTimestamps = val)
);

enrollPhraseInput.addEventListener("input", () => {
  enrollSamples = [];
  enrollTimestamps = [];
  enrollInput.value = "";
  enrollStepEl.textContent = "1";
  enrollStatus.textContent = "Passphrase changed. Sample count reset to 1/3.";
});

enrollForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const target = enrollPhraseInput.value;
  const typed = enrollInput.value;

  if (typed !== target) {
    enrollStatus.textContent = "Exact text mismatch! Try this sample again.";
    enrollInput.value = "";
    enrollTimestamps = [];
    return;
  }

  const intervals = getIntervals(enrollTimestamps);
  if (intervals.length !== target.length - 1) {
    enrollStatus.textContent = "Timing desync detected. Please re-type cleanly.";
    enrollInput.value = "";
    enrollTimestamps = [];
    return;
  }

  enrollSamples.push(intervals);
  enrollInput.value = "";
  enrollTimestamps = [];

  if (enrollSamples.length < 3) {
    enrollStepEl.textContent = String(enrollSamples.length + 1);
    enrollStatus.textContent = `Sample ${enrollSamples.length}/3 recorded!`;
  } else {
    const avgIntervals = enrollSamples[0].map((_, colIdx) => {
      const sum = enrollSamples.reduce((acc, row) => acc + row[colIdx], 0);
      return sum / enrollSamples.length;
    });

    profile = { phrase: target, intervals: avgIntervals };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    enrollSamples = [];
    enrollStepEl.textContent = "1";
    enrollStatus.textContent = "Profile enrolled & saved to localStorage!";
    syncUIState();
  }
});

resetProfileBtn.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  profile = null;
  enrollSamples = [];
  enrollTimestamps = [];
  enrollInput.value = "";
  enrollStepEl.textContent = "1";
  enrollStatus.textContent = "Profile cleared.";
  syncUIState();
});

attachKeystrokeTracker(
  verifyInput,
  () => verifyTimestamps,
  (val) => (verifyTimestamps = val),
  () => {
    if (profile) {
      renderCadenceBars(profile.phrase, profile.intervals, getIntervals(verifyTimestamps));
    }
  }
);

toleranceSlider.addEventListener("input", () => {
  toleranceVal.textContent = toleranceSlider.value;
});

verifyForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!profile) return;

  const typed = verifyInput.value;
  const actualIntervals = getIntervals(verifyTimestamps);
  const tolerance = Number(toleranceSlider.value);
  const isNormalized = normalizedCheckbox.checked;

  let score = 0;
  let unlocked = false;

  if (typed === profile.phrase && actualIntervals.length === profile.intervals.length) {
    score = computeSimilarity(profile.intervals, actualIntervals, tolerance, isNormalized);
    unlocked = score >= 75;
  }

  verifyResult.textContent = unlocked
    ? `UNLOCKED — Cadence Match: ${score}%`
    : `ACCESS DENIED — Cadence Match: ${score}% (Text or rhythm mismatch)`;
  verifyResult.className = `result-box ${unlocked ? "unlocked" : "denied"}`;

  renderCadenceBars(profile.phrase, profile.intervals, actualIntervals);

  attemptHistory.unshift({
    time: new Date().toLocaleTimeString(),
    score,
    unlocked,
    mode: isNormalized ? "Normalized" : "Strict ms"
  });
  attemptHistory = attemptHistory.slice(0, 5);
  historyList.innerHTML = attemptHistory
    .map(
      (a) =>
        `<li><span>${a.time} (${a.mode})</span><strong>${a.unlocked ? "UNLOCKED" : "DENIED"} (${a.score}%)</strong></li>`
    )
    .join("");

  verifyInput.value = "";
  verifyTimestamps = [];
});

function syncUIState() {
  if (profile) {
    enrollBadge.textContent = `ENROLLED: "${profile.phrase}"`;
    enrollBadge.classList.add("enrolled");
    verifyInput.disabled = false;
    verifyBtn.disabled = false;
    verifyResult.textContent = `Ready. Type "${profile.phrase}" to unlock.`;
    verifyResult.className = "result-box";
    renderCadenceBars(profile.phrase, profile.intervals, []);
  } else {
    enrollBadge.textContent = "NOT ENROLLED";
    enrollBadge.classList.remove("enrolled");
    verifyInput.disabled = true;
    verifyBtn.disabled = true;
    verifyResult.textContent = "Enroll a passphrase first.";
    verifyResult.className = "result-box";
    cadenceBars.innerHTML = "";
  }
}

syncUIState();
