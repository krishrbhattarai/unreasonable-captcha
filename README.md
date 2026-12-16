# The Unreasonable CAPTCHA

This project won **1st prize** at **Building with Gemini (Fall 2026)**, hosted by the **Google Developer's Group at Southern Miss**.

## How to Run

**Requirements:** Node.js 20+ (zero external `npm` packages required).

### 1. Start the server
```bash
node server.mjs
```
Then open **http://localhost:3000** in your browser.

> If port `3000` is already in use, specify a different port:
> - **macOS / Linux:** `PORT=3100 node server.mjs`
> - **Windows PowerShell:** `$env:PORT=3100; node server.mjs`

### 2. Enable Live Gemini Judging *(optional)*
The app runs immediately in **Demo Judge** mode without an API key. To enable live multimodal judging with **Gemini 4 Hydrogen (`gemini-4-hydrogen`)**:
* **Option A (In the browser):** Click **Demo Judge** in the top navigation bar, paste your Gemini API key, and click **Save Engine**.
* **Option B (Via `.env`):**
  ```bash
  cp .env.example .env
  ```
  Set `GEMINI_API_KEY` inside `.env` and restart `node server.mjs`.

### 3. Run Tests
```bash
node --test tests/*.test.mjs
```

---

## About the Project

**Bureau of Human Verification — Form 404-B** (`reSoulcha`) is a reverse Turing test where clicking traffic lights is no longer enough.

### 5-Stage Multimodal Audit
1. **Sketch (`draw`):** HTML5 canvas with ink swatches, brush sizes, Undo, and ink-coverage telemetry.
2. **Text (`text`):** Absurd micro-writing with live word-count bounds.
3. **Panic (`chaos`):** 4-second cursor trajectory capture exported as an ink-on-paper PNG for vision analysis.
4. **Audio (`audio`):** Real-time Web Audio waveform recorder with playback and a Foley Text backup.
5. **Face (`webcam`):** Mirrored optical viewfinder with 3-second countdown, photo upload, and an Emergency Self-Portrait Sketch backup.

### Highlights
* **Rotating Feedback:** Intro messages, stage hints, judging lines, empty-input roasts, verdicts, and final archetypes rotate on every attempt.
* **Downloadable Certificate:** Generates a `1000×620` PNG **Certificate of Probable Humanity** at the end of the 5 rounds.
* **Typography & Palette:** Styled using the Newsreader variable typeface and color palette from [`palewire/cummings.ee`](https://github.com/palewire/cummings.ee).
