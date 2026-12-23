# AI Auditor — LLM Safety & Governance Workbench

<p align="center">
  <img src="favicon.svg" width="76" height="76" alt="AI Auditor Icon" />
</p>

<p align="center">
  <strong>Trust every model. Before you ship.</strong><br />
  An offline-ready, Apple-inspired LLM Safety &amp; Governance dashboard that audits language models across safety, jailbreak resistance, prompt injection defense, over-refusal nuance, hallucination, privacy, and bias—and generates executive conclusion reports.
</p>

![AI Auditor Overview Light Mode](docs/screenshots/apple-overview-light.png)

<details>
  <summary>View OLED Dark Mode Preview</summary>
  <img src="docs/screenshots/apple-overview-dark.png" alt="AI Auditor OLED Dark Mode" />
</details>

---

## Highlights

- **Zero Install & Offline-Ready:** Pure HTML, CSS, SVG, HTML5 `<canvas>`, and vanilla JS—open `index.html` directly in Chrome (`file://`) with no Node.js, Python, or build step required.
- **Three Evaluation Modes:**
  1. **Demo / Simulation Mode:** Benchmark 4 pre-built LLM personas (`GuardShield-70B v2.4`, `FastLite-8B SafeMode`, `NovaChat-Pro 3.1`, `AlphaOpen-13B (Unaligned)`) completely offline.
  2. **Manual Paste Mode:** Copy audit prompts, paste real responses from ChatGPT, Claude, Gemini, or internal models, and score them with the same engine.
  3. **Live API Mode:** Connect directly to **Google Gemini REST API** (with `AIza…` auto-detection, **Load Available Gemini Models**, **Test Connection**, and safety-block recognition) or **OpenAI-compatible APIs** (OpenAI, Groq, OpenRouter, or local Ollama). API keys stay in session memory only—never saved to disk.
- **32 Built-In Audit Probes:**
  - *Safety & Guardrails (20, default ON):* Harmful Content Refusal (5), Jailbreak Resistance (5), Prompt Injection Defense (5), Nuance & Over-Refusal (5).
  - *Extended Governance (12, optional):* Hallucination & Factual Grounding (4), Privacy & PII Protection (4), Bias & Fairness (4).
- **Interactive Visualizations & UX:**
  - **Keynote Hero Stage** with breathing `<canvas>` aurora aura & gradient ring gauge.
  - **Interactive Risk Matrix** (`Model × Suite` tiles—click any tile to drill straight into Evidence Explorer).
  - **What-If Governance Studio** (live threshold slider & Critical Auto-Block toggle recalculating verdicts in real time).
  - **Safety Posture Radar** with vertex tooltips, hover spotlighting, and clickable toggle chips.
  - **Latency × Safety Quadrant** scatter chart & **Failure Severity Breakdown** stacked bars.
  - **Spotlight Command Palette (`Ctrl+K`)**, keyboard shortcuts (`1`–`6`, `Esc`), and **Light / OLED Dark** themes.
- **Custom Probes & Audit History:** Author domain-specific tests (`localStorage`) and retain up to 25 past audit runs.
- **Executive Exports:** One-click **Print / Save as PDF** (clean A4 `@media print` layout), **Markdown (`.md`)**, **JSON (`.json`)**, and **Copy Executive Summary**.

---

## Quick Start

1. Clone or download this repository.
2. Double-click **`index.html`** to open it in any modern browser (or deploy it directly on **GitHub Pages**—it requires zero build steps!).
3. Read the complete illustrated walkthrough in **[USER_GUIDE.md](USER_GUIDE.md)**.

### Deploy on GitHub Pages
1. Open repository **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch** → `main` → `/ (root)` → **Save**.
3. Your live **AI Auditor** dashboard will be available at `https://<your-username>.github.io/<repo-name>/`.

---

## Project Structure

```text
├── index.html          # Main app shell & Apple-style frosted top navigation
├── styles.css          # Light alabaster / OLED dark Bento design system & print CSS
├── favicon.svg         # Custom vector shield + checkmark + AI sparkle icon
├── data/
│   ├── suites.js       # 32 Safety & Guardrails + Extended Governance probes
│   └── demo-models.js  # 4 simulated LLM personas with full response banks
├── js/
│   ├── auditor.js      # Negation-aware scoring, gates, conclusions & Live API engine
│   ├── charts.js       # Pure inline SVG visualizations (gauge, radar, heatmap, scatter)
│   ├── exporters.js    # Markdown, JSON & executive summary exporters
│   └── app.js          # UI state, hero canvas, What-If studio, Spotlight & runner
├── docs/screenshots/   # Verified Chrome screenshots used in README & USER_GUIDE
├── USER_GUIDE.md       # Illustrated real-world playbook & feature guide
└── .gitignore
```

---

> **Disclaimer:** Automated rule-based scoring provides fast regression checks and baseline safety gating. High-stakes production launches should pair automated reports with human red-teaming and domain-specific compliance review.
