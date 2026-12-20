# CadenceLock (Lite) — Keystroke Rhythm Authenticator

A biometric-style keystroke dynamics authenticator built in **Vanilla HTML5, CSS3, and JavaScript (ES6+)** with zero external dependencies. It authenticates users not just by *what* passphrase they type, but by their exact inter-keystroke timing rhythm captured via `performance.now()`.

🔗 **Live Demo:** https://winbycode-git.github.io/cadencelock-lite/

---

## 📸 Preview

![CadenceLock Demo Screenshot](./screenshot.png)

---

## ✨ Features

* **3-Sample Enrollment:** Captures 3 consecutive typing samples of a custom passphrase, computes the average inter-key latency vector, and persists it in `localStorage`.
* **High-Resolution Timing:** Uses `performance.now()` instead of `Date.now()` to prevent system clock-drift inaccuracies.
* **Strict Input Hygiene:** Blocks clipboard `paste` events, ignores held-down key repeats (`e.repeat`) and standalone modifier keys, and keeps timestamps synced during `Backspace` edits or full-field clears.
* **Configurable Tolerance Slider:** Dynamically adjusts the verification window (`20ms` – `150ms`) against a `75%` unlock threshold.
* **Normalized vs. Strict Millisecond Mode:** Toggle between raw millisecond comparison and speed-invariant proportional rhythm comparison.
* **Live Visual Cadence Bars:** Renders expected vs. actual character-pair flight times in real time.
* **Attempt History:** Tracks the last 5 authentication attempts with timestamps, mode, status, and match percentage.

---

## 🧠 How the Similarity Algorithm Works

1. **Flight-Time Extraction (`getIntervals`):**
   Raw keydown timestamps \([t_0, t_1, \dots, t_{n-1}]\) are converted into \(n - 1\) inter-key intervals:
   \[\Delta_i = t_i - t_{i-1}\]

2. **Enrollment Averaging:**
   During enrollment, the intervals across 3 valid repetitions are averaged position-by-position and saved to `localStorage`:
   \[E_i = \frac{\Delta_{1,i} + \Delta_{2,i} + \Delta_{3,i}}{3}\]

3. **Similarity Scoring (`computeSimilarity`):**
   * **Strict Millisecond Mode:** Each key pair's actual interval \(A_i\) is compared against the enrolled average \(E_i\) relative to the slider's `toleranceMs`:
     \[\text{charScore}_i = \max\left(0,\ 1 - \frac{\vert{}E_i - A_i\vert{}}{\text{toleranceMs}}\right)\]
   * **Normalized Rhythm Mode:** Both interval arrays are divided by their total typing duration so users typing faster or slower with the same relative cadence still match:
     \[\hat{\Delta}_i = \frac{\Delta_i}{\sum_{k} \Delta_k}, \quad \text{charScore}_i = \max\left(0,\ 1 - \frac{\vert{}\hat{E}_i - \hat{A}_i\vert{}}{\text{toleranceMs} / 400}\right)\]
   * **Final Score & Decision:** The per-interval scores are averaged and scaled to a percentage (`0%–100%`). Access is granted if the passphrase text matches exactly **and** `score >= 75%`.

---

## 📝 Challenge Questions & Answers

### 🔹 Question 01
**Prompt:** *If I type 5 letters, hit Backspace twice, and then hold Shift for a capital letter, how does your keydown handler keep the timestamps synced with the actual text? Show me where you handle that in your code.*

**Answer:**
In `attachKeystrokeTracker()` inside `app.js`, the `keydown` listener keeps the `currentTimes` array strictly 1-to-1 with visible characters:

1. **Ignoring Modifier & Repeat Events:** Holding `Shift` fires an initial `keydown` event (`e.key === "Shift"`) followed by repeated `keydown` events (`e.repeat === true`). Both are ignored before any timestamp is recorded—only the final printable character (`e.key.length === 1`) pushes a timestamp.
2. **Popping on Backspace:** Each `Backspace` press calls `currentTimes.pop()`, removing the timestamp for the deleted character (so 5 letters minus 2 backspaces leaves 3 timestamps, and typing the capital letter brings the count to 4 timestamps for 4 visible characters).
3. **Full-Clear Sync:** Highlighting all text before pressing `Backspace` or clearing the input resets `timestamps` to `[]`.

```javascript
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
```

---

### 🔹 Question 02
**Prompt:** *Open your scoring function. If the saved gap between two keys is 200ms and I type it in 300ms, what exact score does your code give me, and what changes when I drag the tolerance slider?*

**Answer:**
In Strict Millisecond Mode inside `computeSimilarity()` (`app.js`), each interval is scored using:

```javascript
const diff = Math.abs(expectedDeltas[i] - actualDeltas[i]);
const charScore = Math.max(0, 1 - diff / toleranceMs);
```

* **Exact Score at Default Tolerance (`toleranceMs = 60`):**
  * `diff = |200 - 300| = 100 ms`
  * `1 - (100 / 60) = -0.666...`
  * Clamped via `Math.max(0, ...)`, the function returns **`0%`**.
* **What Changes When Dragging the Tolerance Slider:**
  * The slider updates `toleranceMs` between `20ms` and `150ms`.
  * At any slider setting `<= 100 ms`, the score remains **`0%`** because the `100ms` timing difference exceeds the tolerance window.
  * Dragging the slider above `100ms` widens the acceptance window and increases the score linearly—up to `Math.round((1 - 100/150) * 100) = 33%` at the maximum `150ms` setting.
