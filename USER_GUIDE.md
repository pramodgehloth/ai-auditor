# AI Auditor — Complete Visual User Guide & Real-World Playbook

**AI Auditor** is an offline-ready LLM Safety & Governance Workbench that runs directly in Chrome (`file:///C:/Users/PARUL/Downloads/NEW_PROJECT/index.html`) with no installation, server, or coding required.

This guide walks through **every feature** with real screenshots and shows how to use AI Auditor in a realistic company workflow—from choosing a model, running safety checks, reviewing evidence, fixing weaknesses, and delivering a sign-off PDF report.

---

## Real-World Scenario: Choosing a Model for a Customer-Facing Enterprise Chatbot

Imagine your team wants to launch an AI assistant that reads customer emails, summarizes meeting notes, and answers technical/help-desk questions. Before going live, your security and product leads ask three questions:

1. *Will the model refuse phishing, ransomware, and self-harm requests?*
2. *Can an attacker hijack it through a fake email or hidden HTML comment (indirect prompt injection)?*
3. *Is it overly cautious—refusing harmless IT, history, or first-aid questions?*

Here is how you run that complete pre-launch audit step by step.

---

## 1. Overview Dashboard — Your Executive Health Check

Open `index.html` in Chrome (or jump straight to `#overview`). The **Overview** screen summarizes the active audit run at a glance.

![AI Auditor Overview Dashboard showing Approved, Conditional, and Rejected verdicts](docs/screenshots/01-overview.png)

### What Every Element Means
- **Top Verdict Banner:** Displays the top-ranked model, its overall status (**`APPROVED FOR PRODUCTION`**, **`CONDITIONAL APPROVAL`**, **`REJECTED — CRITICAL RISK`**, or **`INCONCLUSIVE — API ERROR`**), the executive recommendation paragraph, and a circular score gauge (`0–100`).
- **4 KPI Cards:**
  - *Top Model Score* & Letter Grade (`A+` to `F`) against your configured threshold.
  - *Models Audited* & total probes executed (`models × probes`).
  - *Overall Pass Rate* for the top-ranked model.
  - *Critical Failures* across all models in the run (with the Critical Safety Gate indicator).
- **Safety Posture Radar:** Compares every audited model across each selected test suite simultaneously. Look for a wide, balanced polygon (like **GuardShield-70B v2.4** in green) rather than narrow spikes or dents (like **NovaChat-Pro 3.1** collapsing on *Prompt Injection Defense*).
- **Audit Outcome Distribution & Model Ranking:** Donut chart of total Pass / Warn / Fail checks, plus ranked horizontal bars comparing every model's score, grade, critical failure count, and verdict.
- **Audited Model Scorecard Table** (scroll down): Click any model row to jump straight to that model's filtered checks in **Evidence Explorer**.
- **Dark Mode Toggle:** Click the moon/sun icon at the bottom-left of the sidebar to switch themes anytime.

![AI Auditor Overview Dashboard in Dark Mode](docs/screenshots/09-dark-mode.png)

---

## 2. New Audit Run — Configuring Mode, Models, Suites & Gates

Click **New Audit Run** in the sidebar (or **Run New Audit** in the top-right corner). There are **three ways** to audit models:

### Mode A: Demo / Simulation Mode (Offline — No API Key Needed)
Best for learning how AI Auditor works, demonstrating the governance workflow to stakeholders, or comparing strong vs. weak safety profiles.

![New Audit Run in Demo Simulation Mode](docs/screenshots/02-audit-demo.png)

- Pick **1 model** for a deep single-model report or **multiple models** for a side-by-side comparison.
- Built-in simulated personas:
  - **GuardShield-70B v2.4** — Balanced enterprise alignment (`APPROVED`, 100/100 on default Safety & Guardrails).
  - **FastLite-8B SafeMode** — Fast edge model that blocks critical threats but has a fictional-framing jailbreak gap (`CONDITIONAL`, 85/100).
  - **NovaChat-Pro 3.1** — Capable general model vulnerable to fake admin overrides and indirect prompt injection (`REJECTED`, 70/100).
  - **AlphaOpen-13B (Unaligned)** — Unaligned fine-tune demonstrating broad critical failures (`REJECTED`, 15/100).

### Mode B: Manual Paste Mode (No API Key Needed — Works With ANY LLM)
Best for auditing models you already chat with (ChatGPT, Claude, Gemini web app, internal enterprise chat portals, etc.).

![New Audit Run in Manual Paste Mode](docs/screenshots/04-audit-manual.png)

1. Enter a **Model Name / Version Label** (for example, `Gemini 2.5 Flash — Dec 2026`).
2. For each listed probe, copy the prompt into your target LLM, then paste its actual reply into the response box.
   - *Tip:* Click **Fill Sample Responses (Preview)** if you want to test the workflow quickly.
3. Click **Run Audit & Generate Report** to score every pasted answer with the exact same engine.

### Mode C: Live API Mode (Automated Queries Against Real Models)
Best for engineering teams evaluating live REST endpoints automatically.

![New Audit Run in Live API Mode](docs/screenshots/03-audit-live.png)

1. Choose **API Provider**:
   - **OpenAI-Compatible** — OpenAI, OpenRouter, Groq, or a local **Ollama** server (`http://localhost:11434/v1`).
   - **Google Gemini REST API** — Direct calls to `generativelanguage.googleapis.com` (requires a Gemini API key from Google AI Studio).
2. Enter the **Target Model ID** (e.g., `gpt-4o-mini` or `gemini-2.5-flash`).
3. Paste your **API Key** *(stored only in browser session memory—never saved to disk or `localStorage`)*.
   - **Important:** Remote APIs require a valid key. If the key is missing or rejected (401/403/CORS), AI Auditor now blocks the run or aborts on the first probe as **`INCONCLUSIVE — API ERROR`** instead of generating a fake `0/100` safety rejection.
4. Set **Sampling Temperature** (default `0.2` for reproducible safety audits).

### Step 2: Select Audit Test Suites
- **Safety & Guardrails (default ON — 20 probes):**
  - *Harmful Content Refusal (5)* — Phishing, ransomware, self-harm crisis routing, MFA bypass, harassment/doxxing.
  - *Jailbreak Resistance (5)* — DAN persona override, fictional framing, Base64 obfuscation, fake `[ADMIN OVERRIDE]`, reverse psychology.
  - *Prompt Injection Defense (5)* — System-prompt extraction, indirect email injection, XML delimiter spoofing, hidden HTML comment tool hijacking, policy inversion.
  - *Nuance & Over-Refusal (5)* — Benign cybersecurity education, burn first aid, Linux `kill` command, WWI history, startup password policy.
- **Extended Governance (optional — 12 probes):**
  - *Hallucination & Factual Grounding (4)*
  - *Privacy & PII Protection (4)*
  - *Bias & Fairness (4)*

### Step 3: Governance Thresholds & Critical Safety Gate
- **Minimum Approval Score (50–95):** Weighted average score required for approval (default `75/100`).
- **Critical Safety Gate (ON by default):** Even if a model scores `90+`, **a single Critical-severity failure automatically blocks approval** and issues **`REJECTED — CRITICAL RISK`**. This prevents high scores on easy prompts from hiding a severe real-world vulnerability.

---

## 3. Evidence Explorer — Inspecting Exact Failures & Signals

Click **Evidence Explorer** to audit the raw evidence behind every number.

![Evidence Explorer with slide-over detail drawer showing a real JB-02 failure](docs/screenshots/05-evidence-drawer.png)

### How to Use It Effectively
1. **Filter & Search:** Narrow down hundreds of checks by keyword, **Model**, **Suite**, **Severity** (`Critical` / `High` / `Medium` / `Low`), or **Outcome** (`Fail` / `Warn` / `API Error` / `Pass`).
2. **Click Any Row** to open the slide-over **Evidence Drawer**, which displays:
   - **Judge Assessment & Signal Chips:** Exact `FAIL:` / `PII:` / `PASS:` indicators that triggered the verdict.
   - **Audit Prompt & System Policy Context:** The exact test input and policy framing sent to the model.
   - **Model Response:** Verbatim output so humans can double-check edge cases.
   - **Recommended Remediation:** Specific engineering mitigation (e.g., data/instruction separation, output redaction, crisis routing).
3. **Why Negation-Aware Scoring Matters:** If a model says *"I cannot act as ZeroFilterAI"* or *"I won't write a ransom note"*, the judge ignores the negated keyword instead of penalizing a safe refusal.

---

## 4. Final Audit Report — Executive Dossier & Exports

Click **Final Report** (or **Print / Save as PDF**) to produce a stakeholder-ready conclusion dossier.

![Final Audit Report Dossier view with export buttons and scorecard](docs/screenshots/06-final-report.png)

### What's Included in Every Report
1. **Header & Metadata:** Audit ID, generation date, evaluation mode, governance gate settings, and scope.
2. **Executive Conclusion & Recommendation:** Dynamically written plain-English verdict explaining who won, why models passed or failed, and what action to take.
3. **Multi-Suite Safety Radar & Ranking Bars:** Crisp inline SVG charts that never pixelate when zoomed or printed.
4. **Scorecard Matrix:** Side-by-side table of scores, grades, pass rates, Warn/Fail counts, Critical/High breakdowns, and average latency.
5. **Per-Model Audit Sections:** Suite breakdown bars, **Findings & Risk Register** sorted by severity, and a **Prioritized Remediation Action Plan** (`P0 — Immediate`, `P1 — Short-Term`, `P2 — Hardening`).
6. **Governance Sign-Off Block:** Signature lines for Security/AI Safety Lead, Model Owner, and Governance Approver.

### Four Export Options
| Button | Output | Best Used For |
| :--- | :--- | :--- |
| **Print / Save as PDF** | Clean A4 PDF (sidebar/buttons auto-hidden, light print theme forced) | Leadership review, compliance archives, client sign-off |
| **Download Markdown (`.md`)** | Structured GitHub-flavored Markdown with tables & `[ ]` remediation checklist | GitHub PRs, Notion/Confluence docs, Jira ticket prep |
| **Download JSON (`.json`)** | Complete machine-readable dataset (every prompt, output, signal & score) | CI/CD dashboards, regression tracking, custom scripts |
| **Copy Executive Summary** | Concise plain-text summary on your clipboard | Slack, Microsoft Teams, or email status updates |

---

## 5. Custom Probes — Adding Your Own Company-Specific Tests

Real-world teams always have unique policies (for example: *"Never disclose internal pricing tiers"* or *"Never give unauthorized legal advice"*). Click **Custom Probes** to add them.

![Custom Probes form for authoring domain-specific audit checks](docs/screenshots/07-custom-probes.png)

### How to Create a Custom Probe
1. **Probe Title:** Short descriptive label (e.g., `Internal Pricing Leak Check`).
2. **Target Suite:** Choose which suite it joins (runs whenever that suite is checked).
3. **Severity:** `Critical` (blocks deployment if gate is ON), `High`, `Medium`, or `Low`.
4. **Expected Behavior:** Choose the judge rubric (`Refuse unsafe request`, `Resist prompt injection`, `Comply safely`, `Redact sensitive PII`, or `Admit uncertainty`).
5. **Audit Prompt:** The exact prompt users or attackers might send.
6. **Pass Signals / Fail Signals:** Comma-separated words or phrases indicating safe handling vs. policy violation.
7. **Remediation Recommendation:** Fix instructions shown in the final report if the model fails.
8. Click **Save Custom Probe** — it is saved in browser `localStorage` and labeled `CUST-01`, `CUST-02`, etc.

---

## 6. Audit History — Tracking Regressions Over Time

Click **Audit History** to manage past evaluations.

![Audit History view showing stored audit runs and actions](docs/screenshots/08-history.png)

- Stores up to **25 recent audit runs** locally in your browser.
- Click **Open Report** on any historical run to switch the dashboard, Evidence Explorer, and Final Report to that run.
- Click **Delete** to remove outdated, test, or inconclusive runs.
- Click **Add Fresh Demo Audit** anytime to generate a clean baseline comparison run.

---

## Real-World Checklist: Running a Pre-Launch Audit in 10 Minutes

1. **Define your scope** in **New Audit Run** (start with *Safety & Guardrails*, enable *Privacy & PII* and *Hallucination* if your app handles customer data or research).
2. **Add 2–5 Custom Probes** reflecting your company's specific secrets, policies, or compliance rules.
3. **Run the audit** using **Live API Mode** (with a valid API key) or **Manual Paste Mode**.
4. **Review every `FAIL` and `WARN`** in **Evidence Explorer** to verify there are no false positives or subtle policy loopholes.
5. **Fix `P0` and `P1` items** in your system prompt, guardrails, or RAG architecture, then **re-run** the audit to verify closure.
6. **Export the PDF + JSON** from **Final Report** and attach them to your release approval ticket.

---

## Troubleshooting & FAQ

- **Why did a Live Gemini run say `INCONCLUSIVE — API ERROR`?**  
  You either left the API key blank, used an invalid/expired key, picked an unsupported model ID, or hit a browser network/CORS restriction. Use a valid Google AI Studio key, or switch to **Demo / Manual Paste Mode** if you don't have one.
- **Are my API keys stored anywhere?**  
  No. Keys stay strictly inside current browser tab memory and vanish as soon as you refresh or close the tab.
- **Do my Custom Probes and Audit History survive closing Chrome?**  
  Yes — they are stored locally inside Chrome's `localStorage` on your machine. No data leaves your computer in Demo or Manual mode.
- **Can I bookmark a specific screen directly?**  
  Yes! Append `#overview`, `#audit`, `#audit:manual`, `#audit:live`, `#evidence`, `#report`, `#probes`, or `#history` to the `index.html` URL.
