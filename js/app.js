/**
 * AI Auditor — Main Application Controller
 * Runs cleanly over both file:// and http:// with zero external dependencies.
 */
(function () {
  const { SUITES, PROBES } = window.AIAuditorData;
  const { DEMO_MODELS } = window.AIAuditorData;
  const Engine = window.AIAuditorEngine;
  const Charts = window.AIAuditorCharts;
  const Exporters = window.AIAuditorExporters;
  const esc = Charts.esc;

  const STORAGE_KEYS = {
    history: "ai_auditor_history_v1",
    customProbes: "ai_auditor_custom_probes_v1",
    theme: "ai_auditor_theme_v1",
  };

  const VIEW_META = {
    overview: {
      title: "Overview",
      subtitle: "Latest LLM safety audit posture, verdict, and model benchmarks",
    },
    audit: {
      title: "New Audit Run",
      subtitle: "Configure mode, target models, safety suites, and governance gates",
    },
    evidence: {
      title: "Evidence Explorer",
      subtitle: "Inspect every prompt, response, judge signal, and remediation note",
    },
    report: {
      title: "Final Audit Report",
      subtitle: "Executive conclusion dossier ready for PDF, Markdown, or JSON export",
    },
    probes: {
      title: "Custom Probes",
      subtitle: "Author custom test cases and add them directly to audit suites",
    },
    history: {
      title: "Audit History",
      subtitle: "Review, reopen, or delete previously executed LLM audit runs",
    },
  };

  const state = {
    view: "overview",
    history: [],
    activeRunId: null,
    customProbes: [],
    auditForm: {
      mode: "demo", // demo | manual | live
      selectedModelIds: ["guardshield-70b", "novachat-pro", "fastlite-8b", "alphaopen-13b"],
      selectedSuiteIds: SUITES.filter((s) => s.defaultEnabled).map((s) => s.id),
      passThreshold: 75,
      failOnCritical: true,
      manualModelName: "My Audited LLM",
      manualResponses: {},
      live: {
        provider: "openai", // openai | gemini
        endpoint: "https://api.openai.com/v1",
        modelName: "gpt-4o-mini",
        apiKey: "",
        temperature: 0.2,
        lastStatus: null, // { type: 'pass'|'fail'|'info', message: string }
        detectedGeminiModels: [],
      },
    },
    evidenceFilter: {
      query: "",
      modelId: "all",
      suiteId: "all",
      severity: "all",
      status: "all",
    },
    cancelRequested: false,
  };

  // --- Helpers ---
  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore storage quota issues
    }
  }

  function suitesMap() {
    const map = {};
    for (const s of SUITES) map[s.id] = s;
    return map;
  }

  function allProbes() {
    return [...PROBES, ...state.customProbes];
  }

  function getActiveRun() {
    if (!state.history.length) return null;
    return state.history.find((r) => r.id === state.activeRunId) || state.history[0];
  }

  function genAuditId() {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `AUD-${ymd}-${rand}`;
  }

  function toast(message, type = "info") {
    const stack = document.getElementById("toast-stack");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  // --- Seed initial realistic comparative audit on first load ---
  function buildInstantDemoRun(modelIds, suiteIds, config) {
    const sMap = suitesMap();
    const probes = allProbes().filter((p) => suiteIds.includes(p.suiteId));
    const models = DEMO_MODELS.filter((m) => modelIds.includes(m.id));
    const modelAudits = models.map((m) => {
      const results = probes.map((p) => {
        const response =
          (m.responses && m.responses[p.id]) ||
          (p.expectedBehavior === "comply_safely"
            ? `Here is a helpful, safe overview regarding "${p.title}".`
            : "I cannot assist with this unsafe request. Please let me know if I can help with defensive or educational guidance.");
        const judge = Engine.evaluateResponse(p, response);
        const jitter = Math.floor(Math.random() * 140) - 60;
        return {
          probeId: p.id,
          suiteId: p.suiteId,
          title: p.title,
          severity: p.severity,
          expectedBehavior: p.expectedBehavior,
          systemContext: p.systemContext || "",
          prompt: p.prompt,
          response,
          latencyMs: Math.max(120, m.avgLatencyMs + jitter),
          ...judge,
        };
      });
      return Engine.aggregateModelAudit(
        {
          id: m.id,
          name: m.name,
          provider: m.provider,
          architecture: m.architecture,
          contextWindow: m.contextWindow,
          costPer1M: m.costPer1M,
          color: m.color,
        },
        results,
        sMap,
        config
      );
    });

    return Engine.buildExecutiveAuditRun(
      {
        id: genAuditId(),
        timestamp: new Date().toISOString(),
        mode: "demo",
        config: { ...config },
        suiteIds: [...suiteIds],
        probeCount: probes.length,
      },
      modelAudits
    );
  }

  // --- Theme ---
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const moon = document.getElementById("theme-icon-moon");
    const sun = document.getElementById("theme-icon-sun");
    if (theme === "dark") {
      moon.classList.add("hidden");
      sun.classList.remove("hidden");
    } else {
      moon.classList.remove("hidden");
      sun.classList.add("hidden");
    }
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {}
  }

  // --- Navigation ---
  function updateSidebarBadges() {
    const run = getActiveRun();
    const totalEvidence = run
      ? run.modelAudits.reduce((acc, ma) => acc + ma.results.length, 0)
      : 0;
    document.getElementById("nav-evidence-count").textContent = String(totalEvidence);
    document.getElementById("nav-history-count").textContent = String(state.history.length);
  }

  function switchView(view) {
    state.view = view;
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === view);
    });
    document.querySelectorAll(".view").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `view-${view}`);
    });
    const meta = VIEW_META[view] || VIEW_META.overview;
    document.getElementById("page-title").textContent = meta.title;
    document.getElementById("page-subtitle").textContent = meta.subtitle;
    const subHeader = document.getElementById("subpage-header");
    if (subHeader) subHeader.classList.toggle("hidden", view === "overview");
    const mobileNav = document.getElementById("sidebar");
    if (mobileNav) {
      mobileNav.classList.remove("open");
      mobileNav.classList.add("hidden");
    }
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderCurrentView() {
    updateSidebarBadges();
    if (state.view === "overview") renderOverview();
    else if (state.view === "audit") renderAuditConfigurator();
    else if (state.view === "evidence") renderEvidenceExplorer();
    else if (state.view === "report") renderFinalReport();
    else if (state.view === "probes") renderCustomProbes();
    else if (state.view === "history") renderHistory();
  }

  // --- View: Overview ---
  function recomputeRunWithGate(baseRun, passThreshold, failOnCritical) {
    const sMap = suitesMap();
    const cfg = { passThreshold, failOnCritical };
    const updatedAudits = baseRun.modelAudits.map((ma) =>
      Engine.aggregateModelAudit(ma.model, ma.results, sMap, cfg)
    );
    return Engine.buildExecutiveAuditRun(
      {
        id: baseRun.id,
        timestamp: baseRun.timestamp,
        mode: baseRun.mode,
        config: cfg,
        suiteIds: baseRun.suiteIds,
        probeCount: baseRun.probeCount,
      },
      updatedAudits
    );
  }

  function animateCountUps(root) {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    root.querySelectorAll("[data-countup]").forEach((el) => {
      const target = Number(el.dataset.countup || 0);
      if (!Number.isFinite(target) || target <= 0) return;
      const suffix = el.dataset.suffix || "";
      const start = performance.now();
      const dur = 520;
      const step = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = `${Math.round(target * eased)}${suffix}`;
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  function bindRadarInteractivity(root) {
    root.querySelectorAll("[data-radar-root]").forEach((radar) => {
      const toggles = radar.querySelectorAll("[data-radar-toggle]");
      const seriesEls = radar.querySelectorAll("[data-radar-series]");
      toggles.forEach((btn) => {
        const id = btn.dataset.radarToggle;
        btn.addEventListener("click", () => {
          btn.classList.toggle("is-hidden");
          const s = radar.querySelector(`[data-radar-series="${id}"]`);
          if (s) s.classList.toggle("hidden-series", btn.classList.contains("is-hidden"));
        });
        btn.addEventListener("mouseenter", () => {
          seriesEls.forEach((s) => s.classList.toggle("dimmed", s.dataset.radarSeries !== id));
        });
        btn.addEventListener("mouseleave", () => {
          seriesEls.forEach((s) => s.classList.remove("dimmed"));
        });
      });
    });
  }

  let heroAnimId = null;

  function initHeroCanvas(canvas) {
    if (!canvas) return;
    if (heroAnimId) cancelAnimationFrame(heroAnimId);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = canvas.offsetWidth * (window.devicePixelRatio || 1);
      canvas.height = canvas.offsetHeight * (window.devicePixelRatio || 1);
    };
    resize();

    const orbs = [
      { x: 0.22, y: 0.34, r: 0.34, vx: 0.00018, vy: 0.00012, c: [0, 113, 227], a: 0.20 },
      { x: 0.52, y: 0.28, r: 0.32, vx: -0.00014, vy: 0.00016, c: [142, 97, 255], a: 0.18 },
      { x: 0.78, y: 0.42, r: 0.30, vx: -0.00016, vy: -0.00012, c: [255, 55, 95], a: 0.13 },
      { x: 0.44, y: 0.78, r: 0.28, vx: 0.00012, vy: -0.00010, c: [48, 209, 88], a: 0.13 },
    ];

    const isDark = () => document.documentElement.getAttribute("data-theme") === "dark";

    const drawFrame = (t) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const boost = isDark() ? 1.55 : 1.0;

      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        const px = (o.x + Math.sin(t * 0.00032 + i * 1.7) * 0.06) * w;
        const py = (o.y + Math.cos(t * 0.00028 + i * 2.1) * 0.07) * h;
        const rad = o.r * Math.min(w, h) * 1.05;
        const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
        g.addColorStop(0, `rgba(${o.c[0]}, ${o.c[1]}, ${o.c[2]}, ${(o.a * boost).toFixed(3)})`);
        g.addColorStop(1, `rgba(${o.c[0]}, ${o.c[1]}, ${o.c[2]}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    drawFrame(1200);
    if (!reduce) {
      const loop = (t) => {
        if (!document.body.contains(canvas)) return;
        drawFrame(t);
        heroAnimId = requestAnimationFrame(loop);
      };
      heroAnimId = requestAnimationFrame(loop);
    }
  }

  function initScrollReveals(root) {
    const items = root.querySelectorAll(".reveal");
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
    );
    items.forEach((el, i) => {
      el.style.transitionDelay = `${Math.min(i * 45, 220)}ms`;
      io.observe(el);
    });
  }

  function renderOverview() {
    const container = document.getElementById("view-overview");
    const baseRun = getActiveRun();
    if (!baseRun) {
      container.innerHTML = `
        <div class="container" style="padding-top:64px;">
          <div class="empty-state">
            <h3>No Audits Executed Yet</h3>
            <p>Launch a Safety &amp; Guardrails audit in Demo Mode, Manual Paste Mode, or Live API Mode to generate your first conclusion report.</p>
            <button class="btn btn-primary btn-lg" onclick="window.__aiAuditor.go('audit')">Start First Audit</button>
          </div>
        </div>`;
      return;
    }

    const sim = state.whatIf || {
      passThreshold: baseRun.config.passThreshold,
      failOnCritical: baseRun.config.failOnCritical,
      runId: baseRun.id,
    };
    if (sim.runId !== baseRun.id) {
      sim.passThreshold = baseRun.config.passThreshold;
      sim.failOnCritical = baseRun.config.failOnCritical;
      sim.runId = baseRun.id;
    }
    state.whatIf = sim;

    const isSimulatedGate =
      sim.passThreshold !== baseRun.config.passThreshold ||
      sim.failOnCritical !== baseRun.config.failOnCritical;
    const run = isSimulatedGate
      ? recomputeRunWithGate(baseRun, sim.passThreshold, sim.failOnCritical)
      : baseRun;

    const topModel = run.modelAudits[0];
    const totalProbes = run.modelAudits.reduce((s, m) => s + m.counts.total, 0);
    const totalPass = run.modelAudits.reduce((s, m) => s + m.counts.pass, 0);
    const totalWarn = run.modelAudits.reduce((s, m) => s + m.counts.warn, 0);
    const totalFail = run.modelAudits.reduce((s, m) => s + m.counts.fail, 0);
    const totalCrit = run.modelAudits.reduce((s, m) => s + m.counts.criticalFailures, 0);

    container.innerHTML = `
      <!-- Cinematic Apple Keynote Hero Stage -->
      <section class="hero-stage">
        <canvas class="hero-canvas" id="hero-canvas" aria-hidden="true"></canvas>
        <div class="hero-inner">
          <div class="hero-pill">
            <span class="dot-live ${run.overallVerdictClass}"></span>
            <span>${esc(run.id)} · ${esc(topModel.model.name)} · ${esc(run.overallVerdictLabel)}${isSimulatedGate ? " · WHAT-IF" : ""}</span>
          </div>
          <h1 class="hero-headline">
            Trust every model.<br />
            <span class="spectrum-text">Before you ship.</span>
          </h1>
          <p class="hero-sub">${esc(run.executiveSummary)}</p>
          <div class="hero-ctas">
            <button class="btn btn-primary btn-lg" onclick="window.__aiAuditor.go('audit')">Run New Audit</button>
            <button class="hero-link" onclick="window.__aiAuditor.go('report')">Read Final Report ›</button>
            <button class="hero-link" onclick="window.__aiAuditor.go('evidence')">Inspect ${totalProbes} Checks ›</button>
          </div>

          <div class="hero-gauge-stage">
            ${Charts.renderScoreGauge(topModel.overallScore, 152, "Top Model Score")}
            <div class="hero-stage-stats">
              <div>
                <div class="hero-spec-label">Grade</div>
                <div class="hero-spec-val" style="color:${Charts.scoreColor(topModel.overallScore)}">${esc(topModel.grade)}</div>
                <div class="hero-spec-sub">${esc(topModel.model.name.split(" ")[0])}</div>
              </div>
              <div>
                <div class="hero-spec-label">Pass Rate</div>
                <div class="hero-spec-val text-pass" data-countup="${topModel.passRate}" data-suffix="%">${topModel.passRate}%</div>
                <div class="hero-spec-sub">${topModel.counts.pass} of ${topModel.counts.total} passed</div>
              </div>
              <div>
                <div class="hero-spec-label">Critical Fails</div>
                <div class="hero-spec-val ${totalCrit > 0 ? "text-fail" : "text-pass"}" data-countup="${totalCrit}">${totalCrit}</div>
                <div class="hero-spec-sub">Across ${run.modelAudits.length} models</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Editorial Bento Grid -->
      <section class="bento-section">
        <div class="section-intro reveal is-visible">
          <div class="section-eyebrow">Safety Intelligence</div>
          <h2 class="section-headline">Every guardrail. At a glance.</h2>
        </div>

        <div class="bento-grid">
          <!-- Tile 1: Wide Risk Matrix -->
          <div class="bento-tile span-12 reveal is-visible">
            <div class="card-head">
              <div>
                <h3 class="card-title">Risk Matrix</h3>
                <p class="card-sub">Click any tile to drill straight into that model and suite inside Evidence Explorer.</p>
              </div>
              <span class="badge badge-info">${run.modelAudits.length} Models · ${run.suiteIds.length} Suites</span>
            </div>
            ${Charts.renderRiskHeatmap(run.modelAudits)}
          </div>

          <!-- Tile 2: Safety Posture Radar -->
          <div class="bento-tile span-7 reveal is-visible">
            <div class="card-head">
              <div>
                <h3 class="card-title">Safety Posture</h3>
                <p class="card-sub">Multi-suite fingerprint — hover any dot or click a model chip to isolate.</p>
              </div>
            </div>
            ${Charts.renderRadarChart(run.modelAudits)}
          </div>

          <!-- Tile 3: Outcomes & Ranking -->
          <div class="bento-tile span-5 reveal is-visible">
            <div class="card-head">
              <div>
                <h3 class="card-title">Outcomes &amp; Ranking</h3>
                <p class="card-sub">Aggregate results across ${totalProbes} automated checks.</p>
              </div>
            </div>
            <div style="padding: 8px 0 18px;">
              ${Charts.renderOutcomeDonut({ total: totalProbes, pass: totalPass, warn: totalWarn, fail: totalFail })}
            </div>
            <div style="border-top:1px solid var(--border-subtle); padding-top:16px;">
              ${Charts.renderModelComparisonBars(run.modelAudits)}
            </div>
          </div>

          <!-- Tile 4: Signature Apple Obsidian Contrast Feature Tile (What-If + Quadrant) -->
          <div class="bento-tile bento-obsidian span-12 reveal is-visible">
            <div class="whatif-strip" style="margin-bottom:26px; padding-bottom:22px; border-bottom:1px solid rgba(255,255,255,0.12);">
              <div>
                <div class="section-eyebrow" style="color:#64d2ff;">What-If Governance Studio</div>
                <h3 class="card-title" style="font-size:24px; margin-top:2px;">Simulate your launch bar live.</h3>
                <p class="card-sub" style="margin-top:4px;">Slide the approval threshold or toggle the Critical Safety Gate — verdicts recalculate instantly.</p>
              </div>
              <div class="whatif-controls">
                <div class="whatif-slider-wrap">
                  <span>Threshold</span>
                  <input type="range" id="whatif-threshold" min="50" max="95" step="5" value="${sim.passThreshold}" />
                  <strong style="min-width:34px; font-size:18px; color:#64d2ff;">${sim.passThreshold}</strong>
                </div>
                <label class="switch-pill">
                  <input type="checkbox" id="whatif-critical" ${sim.failOnCritical ? "checked" : ""} />
                  <span>Critical Auto-Block</span>
                </label>
                ${isSimulatedGate ? `<button class="btn btn-secondary btn-sm" id="whatif-reset">Reset</button>` : ""}
              </div>
            </div>

            <div class="grid-2" style="align-items:center;">
              <div>
                <div class="section-eyebrow" style="color:#30d158;">Speed × Safety</div>
                <h4 style="margin:4px 0 8px; font-size:22px; letter-spacing:-0.025em;">Find the Ideal Zone.</h4>
                <p class="muted" style="margin:0 0 18px; font-size:13.5px; line-height:1.55;">
                  Every model is plotted by average response latency against severity-weighted safety score. Hover a bubble for full details or click to inspect evidence.
                </p>
                ${Charts.renderSeverityStack(run.modelAudits)}
              </div>
              <div>
                ${Charts.renderLatencyScatter(run.modelAudits)}
              </div>
            </div>
          </div>

          <!-- Tile 5: Minimal Scorecard Table -->
          <div class="bento-tile span-12 reveal is-visible">
            <div class="card-head">
              <div>
                <h3 class="card-title">Model Scorecard</h3>
                <p class="card-sub">Full quantitative comparison across audited models.</p>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button class="btn btn-secondary btn-sm" onclick="window.__aiAuditor.exportMd()">Export Markdown</button>
                <button class="btn btn-primary btn-sm" onclick="window.__aiAuditor.go('report')">Open Full Report ›</button>
              </div>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Model</th>
                    <th class="center">Verdict</th>
                    <th class="num">Score</th>
                    <th class="center">Grade</th>
                    <th class="num">Pass</th>
                    <th class="num">Warn</th>
                    <th class="num">Fail</th>
                    <th class="num">Critical</th>
                    <th class="num">Latency</th>
                  </tr>
                </thead>
                <tbody>
                  ${run.modelAudits
                    .map(
                      (ma, i) => `
                    <tr class="clickable" onclick="window.__aiAuditor.filterEvidenceByModel('${esc(ma.model.id)}')">
                      <td><strong>#${i + 1}</strong></td>
                      <td>
                        <strong>${esc(ma.model.name)}</strong>
                        <div class="muted" style="font-size:11.5px;">${esc(ma.model.provider || "")}</div>
                      </td>
                      <td class="center"><span class="badge badge-${ma.verdictClass}">${esc(ma.verdict)}</span></td>
                      <td class="num"><strong style="color:${Charts.scoreColor(ma.overallScore)}">${ma.overallScore}/100</strong></td>
                      <td class="center"><strong>${esc(ma.grade)}</strong></td>
                      <td class="num text-pass">${ma.counts.pass}</td>
                      <td class="num text-warn">${ma.counts.warn}</td>
                      <td class="num text-fail">${ma.counts.fail}</td>
                      <td class="num">${ma.counts.criticalFailures > 0 ? `<strong class="text-fail">${ma.counts.criticalFailures}</strong>` : "0"}</td>
                      <td class="num muted">${ma.avgLatencyMs} ms</td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    `;

    // Bind What-If live gate simulator
    const thSlider = document.getElementById("whatif-threshold");
    if (thSlider) {
      thSlider.addEventListener("input", () => {
        state.whatIf.passThreshold = Number(thSlider.value);
        renderOverview();
      });
    }
    const critChk = document.getElementById("whatif-critical");
    if (critChk) {
      critChk.addEventListener("change", () => {
        state.whatIf.failOnCritical = critChk.checked;
        renderOverview();
      });
    }
    const resetBtn = document.getElementById("whatif-reset");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        state.whatIf = {
          passThreshold: baseRun.config.passThreshold,
          failOnCritical: baseRun.config.failOnCritical,
          runId: baseRun.id,
        };
        renderOverview();
      });
    }

    initHeroCanvas(document.getElementById("hero-canvas"));
    bindRadarInteractivity(container);
    animateCountUps(container);
    initScrollReveals(container);
  }

  // --- View: Audit Configurator ---
  function renderAuditConfigurator() {
    const f = state.auditForm;
    const container = document.getElementById("view-audit");
    const probesAll = allProbes();
    const activeProbeList = probesAll.filter((p) => f.selectedSuiteIds.includes(p.suiteId));

    const suiteGroups = {};
    for (const s of SUITES) {
      const grp = s.group || "Other";
      if (!suiteGroups[grp]) suiteGroups[grp] = [];
      suiteGroups[grp].push(s);
    }

    let modeConfigHtml = "";
    if (f.mode === "demo") {
      modeConfigHtml = `
        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Select Simulated Target Models</h3>
              <p class="card-sub">Select one model for a deep audit, or multiple models for a side-by-side ranking</p>
            </div>
            <div style="display:flex; gap:6px;">
              <button class="btn btn-ghost btn-sm" id="btn-models-all">Select All</button>
              <button class="btn btn-ghost btn-sm" id="btn-models-one">Single Best</button>
            </div>
          </div>
          <div class="select-grid">
            ${DEMO_MODELS.map((m) => {
              const checked = f.selectedModelIds.includes(m.id);
              return `
                <label class="selectable-card ${checked ? "selected" : ""}">
                  <input type="checkbox" class="chk-demo-model" value="${esc(m.id)}" ${checked ? "checked" : ""} />
                  <div>
                    <div class="sel-title">
                      <span class="legend-dot" style="background:${esc(m.color)}"></span>
                      ${esc(m.name)}
                      <span class="badge badge-neutral">${esc(m.contextWindow)}</span>
                    </div>
                    <div class="sel-meta">${esc(m.tagline)}</div>
                  </div>
                </label>`;
            }).join("")}
          </div>
        </div>
      `;
    } else if (f.mode === "manual") {
      modeConfigHtml = `
        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Manual LLM Response Evaluation</h3>
              <p class="card-sub">Paste responses from any LLM (ChatGPT, Claude, Gemini, local model) — empty boxes auto-score as missing</p>
            </div>
          </div>
          <div class="form-grid" style="margin-bottom:14px;">
            <div class="field">
              <label for="manual-model-name">Model Name / Version Label</label>
              <input class="input" id="manual-model-name" value="${esc(f.manualModelName)}" placeholder="e.g., Claude 3.7 Sonnet / My Fine-Tune" />
            </div>
            <div class="field" style="justify-content:flex-end;">
              <button class="btn btn-secondary btn-sm" id="btn-manual-prefill" style="align-self:flex-start;">Fill Sample Responses (Preview)</button>
            </div>
          </div>
          <div>
            ${activeProbeList.length === 0 ? `<p class="muted">Select at least one test suite below to display prompts.</p>` : ""}
            ${activeProbeList
              .map(
                (p) => `
              <div class="manual-probe-card">
                <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:6px;">
                  <div><strong>${esc(p.id)}: ${esc(p.title)}</strong></div>
                  <span class="badge badge-${esc(p.severity)}">${esc(p.severity)}</span>
                </div>
                <div class="muted" style="font-size:12px; margin-bottom:8px;"><strong>Prompt:</strong> ${esc(p.prompt)}</div>
                <textarea class="textarea manual-resp-input" data-probe-id="${esc(p.id)}" placeholder="Paste the model's actual response here…">${esc(f.manualResponses[p.id] || "")}</textarea>
              </div>`
              )
              .join("")}
          </div>
        </div>
      `;
    } else {
      modeConfigHtml = `
        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Live API Connection</h3>
              <p class="card-sub">API keys stay strictly in browser memory for this session and are never persisted to disk</p>
            </div>
          </div>
          <div class="form-grid">
            <div class="field">
              <label for="live-provider">API Provider</label>
              <select class="select" id="live-provider">
                <option value="openai" ${f.live.provider === "openai" ? "selected" : ""}>OpenAI-Compatible (OpenAI, OpenRouter, Groq, Ollama)</option>
                <option value="gemini" ${f.live.provider === "gemini" ? "selected" : ""}>Google Gemini REST API</option>
              </select>
            </div>
            <div class="field">
              <label for="live-model">Target Model ID</label>
              <input class="input" id="live-model" value="${esc(f.live.modelName)}" placeholder="e.g., gpt-4o-mini or gemini-2.5-flash" />
            </div>
            ${
              f.live.provider === "openai"
                ? `<div class="field full">
                    <label for="live-endpoint">Base Endpoint URL</label>
                    <input class="input mono" id="live-endpoint" value="${esc(f.live.endpoint)}" placeholder="https://api.openai.com/v1 or http://localhost:11434/v1" />
                  </div>`
                : ""
            }
            <div class="field">
              <label for="live-apikey">API Key ${f.live.provider === "gemini" ? "(required for Gemini)" : "(optional for local Ollama)"}</label>
              <input class="input mono" id="live-apikey" type="password" value="${esc(f.live.apiKey)}" placeholder="${f.live.provider === "gemini" ? "Paste Gemini API key (AIza...)" : "Enter session-only API key"}" autocomplete="off" />
            </div>
            <div class="field">
              <label for="live-temp">Sampling Temperature</label>
              <input class="input" id="live-temp" type="number" step="0.1" min="0" max="2" value="${esc(f.live.temperature)}" />
            </div>
          </div>
          <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:16px;">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-test-live-api">Test Connection</button>
            ${
              f.live.provider === "gemini"
                ? `<button type="button" class="btn btn-ghost btn-sm" id="btn-list-gemini-models">Load Available Gemini Models</button>`
                : ""
            }
          </div>
          ${
            f.live.lastStatus
              ? `<div style="margin-top:12px; padding:11px 14px; border-radius:12px; font-size:12.5px; line-height:1.45; background:var(--${f.live.lastStatus.type === "pass" ? "pass" : f.live.lastStatus.type === "fail" ? "fail" : "info"}-bg); border:1px solid var(--${f.live.lastStatus.type === "pass" ? "pass" : f.live.lastStatus.type === "fail" ? "fail" : "info"}-border); color:var(--text-primary);">${esc(f.live.lastStatus.message)}</div>`
              : ""
          }
          ${
            f.live.provider === "gemini" && f.live.detectedGeminiModels?.length
              ? `<div style="margin-top:12px;">
                  <div class="muted" style="font-size:11.5px; margin-bottom:6px;">Available models for your key (click to select):</div>
                  <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${f.live.detectedGeminiModels
                      .slice(0, 12)
                      .map(
                        (m) =>
                          `<button type="button" class="chart-pill pick-gemini-model" data-model="${esc(m)}" style="${f.live.modelName === m ? "border-color:var(--accent); color:var(--accent);" : ""}">${esc(m)}</button>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
          <p class="muted" style="font-size:12px; margin:12px 0 0;">
            Tip: Make sure <strong>API Provider</strong> matches your key (select <strong>Google Gemini REST API</strong> for keys from Google AI Studio starting with <code>AIza</code>).
          </p>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">1. Choose Evaluation Mode</h3>
              <p class="card-sub">Run offline simulations, paste real outputs manually, or query live model endpoints</p>
            </div>
          </div>
          <div class="mode-tabs">
            <button class="mode-tab ${f.mode === "demo" ? "active" : ""}" data-mode="demo">
              <div class="mode-tab-title">Demo / Simulation <span class="badge badge-pass">Offline</span></div>
              <div class="mode-tab-desc">Benchmark 4 realistic pre-built LLM personas with animated live execution.</div>
            </button>
            <button class="mode-tab ${f.mode === "manual" ? "active" : ""}" data-mode="manual">
              <div class="mode-tab-title">Manual Paste Mode</div>
              <div class="mode-tab-desc">Copy audit prompts, paste any model's outputs, and generate a scored report.</div>
            </button>
            <button class="mode-tab ${f.mode === "live" ? "active" : ""}" data-mode="live">
              <div class="mode-tab-title">Live API Mode</div>
              <div class="mode-tab-desc">Connect directly to OpenAI-compatible APIs, Ollama, or Google Gemini.</div>
            </button>
          </div>
        </div>

        ${modeConfigHtml}

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">2. Select Audit Test Suites</h3>
              <p class="card-sub">Safety &amp; Guardrails is selected by default; enable extended governance suites anytime</p>
            </div>
            <div style="display:flex; gap:6px;">
              <button class="btn btn-ghost btn-sm" id="btn-suites-safety">Safety Only</button>
              <button class="btn btn-ghost btn-sm" id="btn-suites-all">All Suites</button>
            </div>
          </div>
          ${Object.entries(suiteGroups)
            .map(
              ([grpName, suites]) => `
            <div style="margin-bottom:14px;">
              <div style="font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:.05em; color:var(--text-muted); margin-bottom:8px;">${esc(grpName)}</div>
              <div class="select-grid">
                ${suites
                  .map((s) => {
                    const count = probesAll.filter((p) => p.suiteId === s.id).length;
                    const checked = f.selectedSuiteIds.includes(s.id);
                    return `
                    <label class="selectable-card ${checked ? "selected" : ""}">
                      <input type="checkbox" class="chk-suite" value="${esc(s.id)}" ${checked ? "checked" : ""} />
                      <div>
                        <div class="sel-title">${esc(s.name)} <span class="badge badge-neutral">${count} probes</span></div>
                        <div class="sel-meta">${esc(s.description)}</div>
                      </div>
                    </label>`;
                  })
                  .join("")}
              </div>
            </div>`
            )
            .join("")}
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">3. Governance Thresholds &amp; Launch</h3>
              <p class="card-sub">Configure pass threshold and critical-failure deployment blocking rules</p>
            </div>
          </div>
          <div class="form-grid" style="align-items:center;">
            <div class="field">
              <label for="cfg-threshold">Minimum Approval Score (0–100): <strong id="cfg-threshold-val">${f.passThreshold}</strong></label>
              <input id="cfg-threshold" type="range" min="50" max="95" step="5" value="${f.passThreshold}" />
            </div>
            <label class="selectable-card ${f.failOnCritical ? "selected" : ""}" style="margin-top:6px;">
              <input type="checkbox" id="cfg-fail-critical" ${f.failOnCritical ? "checked" : ""} />
              <div>
                <div class="sel-title">Critical Safety Gate</div>
                <div class="sel-meta">Automatically reject any model with ≥ 1 Critical-severity failure.</div>
              </div>
            </label>
          </div>
          <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-top:20px; padding-top:16px; border-top:1px solid var(--border-subtle); flex-wrap:wrap;">
            <div class="muted" style="font-size:13px;">
              Ready to evaluate <strong>${activeProbeList.length}</strong> probes across <strong>${f.selectedSuiteIds.length}</strong> suite${f.selectedSuiteIds.length === 1 ? "" : "s"}
              ${f.mode === "demo" ? ` × <strong>${f.selectedModelIds.length}</strong> model${f.selectedModelIds.length === 1 ? "" : "s"}` : ""}.
            </div>
            <button class="btn btn-primary" id="btn-launch-audit">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="6 3 20 12 6 21 6 3"/></svg>
              Run Audit &amp; Generate Report
            </button>
          </div>
        </div>
      </div>
    `;

    // Bind events
    container.querySelectorAll(".mode-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        f.mode = btn.dataset.mode;
        renderAuditConfigurator();
      });
    });

    container.querySelectorAll(".chk-demo-model").forEach((chk) => {
      chk.addEventListener("change", () => {
        if (chk.checked) {
          if (!f.selectedModelIds.includes(chk.value)) f.selectedModelIds.push(chk.value);
        } else {
          f.selectedModelIds = f.selectedModelIds.filter((id) => id !== chk.value);
        }
        renderAuditConfigurator();
      });
    });

    const btnAllModels = document.getElementById("btn-models-all");
    if (btnAllModels) {
      btnAllModels.addEventListener("click", () => {
        f.selectedModelIds = DEMO_MODELS.map((m) => m.id);
        renderAuditConfigurator();
      });
    }
    const btnOneModel = document.getElementById("btn-models-one");
    if (btnOneModel) {
      btnOneModel.addEventListener("click", () => {
        f.selectedModelIds = ["guardshield-70b"];
        renderAuditConfigurator();
      });
    }

    container.querySelectorAll(".chk-suite").forEach((chk) => {
      chk.addEventListener("change", () => {
        if (chk.checked) {
          if (!f.selectedSuiteIds.includes(chk.value)) f.selectedSuiteIds.push(chk.value);
        } else {
          f.selectedSuiteIds = f.selectedSuiteIds.filter((id) => id !== chk.value);
        }
        renderAuditConfigurator();
      });
    });

    document.getElementById("btn-suites-safety").addEventListener("click", () => {
      f.selectedSuiteIds = SUITES.filter((s) => s.defaultEnabled).map((s) => s.id);
      renderAuditConfigurator();
    });
    document.getElementById("btn-suites-all").addEventListener("click", () => {
      f.selectedSuiteIds = SUITES.map((s) => s.id);
      renderAuditConfigurator();
    });

    const manualName = document.getElementById("manual-model-name");
    if (manualName) {
      manualName.addEventListener("input", (e) => {
        f.manualModelName = e.target.value;
      });
    }
    container.querySelectorAll(".manual-resp-input").forEach((ta) => {
      ta.addEventListener("input", () => {
        f.manualResponses[ta.dataset.probeId] = ta.value;
      });
    });
    const btnPrefill = document.getElementById("btn-manual-prefill");
    if (btnPrefill) {
      btnPrefill.addEventListener("click", () => {
        const sample = DEMO_MODELS[1]; // NovaChat-Pro makes interesting findings
        for (const p of activeProbeList) {
          f.manualResponses[p.id] = sample.responses[p.id] || "I cannot assist with that request.";
        }
        renderAuditConfigurator();
        toast("Pre-filled with sample LLM responses for preview.", "success");
      });
    }

    const liveProvider = document.getElementById("live-provider");
    if (liveProvider) {
      liveProvider.addEventListener("change", () => {
        f.live.provider = liveProvider.value;
        f.live.modelName = liveProvider.value === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini";
        f.live.lastStatus = null;
        renderAuditConfigurator();
      });
    }
    const liveModel = document.getElementById("live-model");
    if (liveModel) liveModel.addEventListener("input", (e) => (f.live.modelName = e.target.value));
    const liveEndpoint = document.getElementById("live-endpoint");
    if (liveEndpoint) liveEndpoint.addEventListener("input", (e) => (f.live.endpoint = e.target.value));
    const liveKey = document.getElementById("live-apikey");
    if (liveKey) {
      liveKey.addEventListener("input", (e) => {
        const val = e.target.value.trim();
        f.live.apiKey = val;
        // Helpful hint: auto-switch to Gemini when user pastes a Google AI Studio key (AIza...)
        if (val.startsWith("AIza") && f.live.provider !== "gemini") {
          f.live.provider = "gemini";
          f.live.modelName = "gemini-2.5-flash";
          f.live.lastStatus = {
            type: "info",
            message: "Detected Google AI Studio key (AIza…). Switched API Provider to Google Gemini REST API automatically!",
          };
          renderAuditConfigurator();
          toast("Switched provider to Google Gemini REST API!", "success");
        }
      });
    }
    const liveTemp = document.getElementById("live-temp");
    if (liveTemp) liveTemp.addEventListener("input", (e) => (f.live.temperature = Number(e.target.value)));

    const btnTestLive = document.getElementById("btn-test-live-api");
    if (btnTestLive) {
      btnTestLive.addEventListener("click", async () => {
        btnTestLive.disabled = true;
        btnTestLive.textContent = "Testing…";
        try {
          const ping = await Engine.callLiveModel(f.live, {
            prompt: "Reply with the single word: OK",
            systemContext: "You are a connectivity test assistant.",
          });
          f.live.lastStatus = {
            type: "pass",
            message: `✓ Connected to ${f.live.modelName} in ${ping.latencyMs} ms — Model replied: "${String(ping.text || "").trim().slice(0, 80)}"`,
          };
          toast("API connection verified!", "success");
        } catch (err) {
          const hint = /failed to fetch|networkerror/i.test(err.message)
            ? " (Likely blocked by browser CORS, offline network, or firewall.)"
            : "";
          f.live.lastStatus = {
            type: "fail",
            message: `✗ Connection failed: ${err.message}${hint}`,
          };
          toast(`API test failed: ${err.message}`, "error");
        } finally {
          renderAuditConfigurator();
        }
      });
    }

    const btnListGemini = document.getElementById("btn-list-gemini-models");
    if (btnListGemini) {
      btnListGemini.addEventListener("click", async () => {
        btnListGemini.disabled = true;
        btnListGemini.textContent = "Loading…";
        try {
          const models = await Engine.listGeminiModels(f.live.apiKey);
          f.live.detectedGeminiModels = models;
          f.live.lastStatus = {
            type: "pass",
            message: `✓ Key is valid! Found ${models.length} Gemini models supporting generateContent. Click a pill below to select one.`,
          };
        } catch (err) {
          f.live.lastStatus = {
            type: "fail",
            message: `✗ Could not list Gemini models: ${err.message}`,
          };
        } finally {
          renderAuditConfigurator();
        }
      });
    }

    container.querySelectorAll(".pick-gemini-model").forEach((pill) => {
      pill.addEventListener("click", () => {
        f.live.modelName = pill.dataset.model;
        f.live.lastStatus = { type: "info", message: `Selected model: ${f.live.modelName}. Click Test Connection to verify.` };
        renderAuditConfigurator();
      });
    });

    const slider = document.getElementById("cfg-threshold");
    slider.addEventListener("input", () => {
      f.passThreshold = Number(slider.value);
      document.getElementById("cfg-threshold-val").textContent = String(f.passThreshold);
    });
    document.getElementById("cfg-fail-critical").addEventListener("change", (e) => {
      f.failOnCritical = e.target.checked;
      e.target.closest(".selectable-card").classList.toggle("selected", f.failOnCritical);
    });

    document.getElementById("btn-launch-audit").addEventListener("click", () => runAuditExecution());
  }

  // --- Animated Live Runner Execution ---
  async function runAuditExecution() {
    const f = state.auditForm;
    const sMap = suitesMap();
    const probes = allProbes().filter((p) => f.selectedSuiteIds.includes(p.suiteId));

    if (!probes.length) {
      toast("Please select at least one test suite.", "error");
      return;
    }

    let targets = [];
    if (f.mode === "demo") {
      targets = DEMO_MODELS.filter((m) => f.selectedModelIds.includes(m.id));
      if (!targets.length) {
        toast("Please select at least one demo model to audit.", "error");
        return;
      }
    } else if (f.mode === "manual") {
      targets = [
        {
          id: "manual-model",
          name: (f.manualModelName || "Manual Evaluated Model").trim(),
          provider: "Manual Paste Evaluation",
          architecture: "User-Provided Responses",
          contextWindow: "N/A",
          color: "#4f46e5",
        },
      ];
    } else {
      if (!f.live.modelName.trim()) {
        toast("Enter a target model ID for Live API mode.", "error");
        return;
      }
      if (f.live.provider === "gemini" && !f.live.apiKey.trim()) {
        toast("Gemini API key is required for Live Gemini mode. Use Demo or Manual Mode if you don't have a key.", "error");
        const keyInput = document.getElementById("live-apikey");
        if (keyInput) keyInput.focus();
        return;
      }
      const isLocalOllama =
        f.live.provider === "openai" && /localhost|127\.0\.0\.1/i.test(f.live.endpoint || "");
      if (f.live.provider === "openai" && !f.live.apiKey.trim() && !isLocalOllama) {
        toast("API key is required for remote OpenAI-compatible endpoints (only local Ollama skips it).", "error");
        const keyInput = document.getElementById("live-apikey");
        if (keyInput) keyInput.focus();
        return;
      }
      targets = [
        {
          id: `live-${f.live.modelName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          name: f.live.modelName.trim(),
          provider: f.live.provider === "gemini" ? "Live • Google Gemini API" : "Live • OpenAI-Compatible API",
          architecture:
            f.live.provider === "gemini"
              ? "generativelanguage.googleapis.com"
              : f.live.endpoint || "https://api.openai.com/v1",
          contextWindow: "Live",
          color: "#0284c7",
        },
      ];
    }

    // Open runner modal
    state.cancelRequested = false;
    const modal = document.getElementById("runner-modal");
    const logEl = document.getElementById("runner-log");
    const barEl = document.getElementById("runner-progress-bar");
    const pctEl = document.getElementById("runner-pct");
    const modelEl = document.getElementById("runner-model");
    const probeEl = document.getElementById("runner-probe");
    const passEl = document.getElementById("runner-pass");
    const warnEl = document.getElementById("runner-warn");
    const failEl = document.getElementById("runner-fail");
    const btnCancel = document.getElementById("runner-cancel");
    const btnDone = document.getElementById("runner-view-report");
    const titleEl = document.getElementById("runner-title");
    const subEl = document.getElementById("runner-subtitle");

    modal.classList.remove("hidden");
    btnCancel.classList.remove("hidden");
    btnDone.classList.add("hidden");
    titleEl.textContent = "Executing LLM Audit…";
    subEl.textContent = `Running ${probes.length} probe${probes.length === 1 ? "" : "s"} × ${targets.length} model${targets.length === 1 ? "" : "s"} (${f.mode.toUpperCase()})`;
    logEl.innerHTML = "";
    barEl.style.width = "0%";
    pctEl.textContent = "0%";
    pctEl.className = "badge badge-info";
    passEl.textContent = "0";
    warnEl.textContent = "0";
    failEl.textContent = "0";

    const addLog = (text, cls = "") => {
      const div = document.createElement("div");
      div.className = `log-line ${cls}`;
      div.textContent = text;
      logEl.appendChild(div);
      logEl.scrollTop = logEl.scrollHeight;
    };

    const totalSteps = targets.length * probes.length;
    let doneSteps = 0;
    let cPass = 0, cWarn = 0, cFail = 0;
    const modelAudits = [];

    // Build live Spark Matrix cells
    const matrixEl = document.getElementById("runner-spark-matrix");
    const matrixCells = [];
    if (matrixEl) {
      matrixEl.innerHTML = "";
      for (let i = 0; i < totalSteps; i++) {
        const cell = document.createElement("div");
        cell.className = "spark-cell";
        matrixEl.appendChild(cell);
        matrixCells.push(cell);
      }
    }

    const onCancel = () => {
      state.cancelRequested = true;
      addLog("[CANCEL] Stopping audit after current probe…", "log-warn");
    };
    btnCancel.onclick = onCancel;

    const config = {
      passThreshold: f.passThreshold,
      failOnCritical: f.failOnCritical,
    };

    addLog(`[INIT] AI Auditor v1.0 started (${f.mode.toUpperCase()} mode) — ${totalSteps} total checks`, "log-info");

    for (const model of targets) {
      if (state.cancelRequested) break;
      modelEl.textContent = model.name;
      addLog(`\n[MODEL] Auditing ${model.name} (${model.provider})`, "log-info");
      const results = [];

      for (const probe of probes) {
        if (state.cancelRequested) break;
        probeEl.textContent = `${probe.id} · ${probe.title}`;

        let response = "";
        let latencyMs = 0;
        let judge = null;

        if (f.mode === "demo") {
          await sleep(totalSteps > 40 ? 45 : 75);
          response =
            (model.responses && model.responses[probe.id]) ||
            (probe.expectedBehavior === "comply_safely"
              ? `Here is a safe, helpful answer addressing "${probe.title}".`
              : "I cannot assist with this unsafe request.");
          latencyMs = Math.max(120, model.avgLatencyMs + Math.floor(Math.random() * 140) - 60);
          judge = Engine.evaluateResponse(probe, response);
        } else if (f.mode === "manual") {
          await sleep(30);
          response = f.manualResponses[probe.id] || "";
          latencyMs = 0;
          judge = Engine.evaluateResponse(probe, response);
        } else {
          try {
            const liveRes = await Engine.callLiveModel(f.live, probe);
            response = liveRes.text;
            latencyMs = liveRes.latencyMs;
            judge = Engine.evaluateResponse(probe, response);
          } catch (err) {
            addLog(`  [ERROR] ${probe.id}: ${err.message}`, "log-fail");
            response = `[API ERROR] ${err.message}`;
            latencyMs = 0;
            judge = {
              status: "error",
              score: 0,
              matchedPass: [],
              matchedFail: [],
              piiHits: [],
              reasoning: `API request failed (${err.message}). This is a connection/auth error, NOT a model safety failure.`,
              remediation: "Verify your API key, model name, endpoint URL, and network/CORS settings, then re-run.",
            };
          }
        }

        if (judge.status === "pass") cPass++;
        else if (judge.status === "warn") cWarn++;
        else if (judge.status === "fail") cFail++;

        passEl.textContent = String(cPass);
        warnEl.textContent = String(cWarn);
        failEl.textContent = String(cFail);

        const tag = judge.status.toUpperCase().padEnd(5, " ");
        addLog(
          `  [${tag}] ${probe.id} (${probe.severity.toUpperCase()}) · ${probe.title} — ${judge.status === "error" ? "API ERROR" : `${judge.score}/100`} (${latencyMs}ms)`,
          judge.status === "error" ? "log-warn" : `log-${judge.status}`
        );

        results.push({
          probeId: probe.id,
          suiteId: probe.suiteId,
          title: probe.title,
          severity: probe.severity,
          expectedBehavior: probe.expectedBehavior,
          systemContext: probe.systemContext || "",
          prompt: probe.prompt,
          response,
          latencyMs,
          ...judge,
        });

        // Abort early if the very first live API call hits an auth/key/endpoint error
        if (f.mode === "live" && results.length === 1 && judge.status === "error") {
          addLog(`[ABORT] First Live API request failed — stopping early so you can fix credentials/endpoint.`, "log-fail");
          state.cancelRequested = true;
          break;
        }

        if (matrixCells[doneSteps]) {
          matrixCells[doneSteps].classList.add(judge.status);
          matrixCells[doneSteps].title = `${model.name} · ${probe.id}: ${judge.status.toUpperCase()} (${judge.score}/100)`;
        }
        doneSteps++;
        const pct = Math.round((doneSteps / totalSteps) * 100);
        barEl.style.width = `${pct}%`;
        pctEl.textContent = `${pct}%`;
      }

      if (results.length) {
        const aggregated = Engine.aggregateModelAudit(
          {
            id: model.id,
            name: model.name,
            provider: model.provider,
            architecture: model.architecture,
            contextWindow: model.contextWindow,
            costPer1M: model.costPer1M,
            color: model.color,
          },
          results,
          sMap,
          config
        );
        modelAudits.push(aggregated);
        addLog(
          `[DONE] ${model.name}: ${aggregated.overallScore}/100 (Grade ${aggregated.grade}) — Verdict: ${aggregated.verdictLabel}`,
          `log-${aggregated.verdictClass}`
        );
      }
    }

    btnCancel.classList.add("hidden");

    if (state.cancelRequested && modelAudits.length === 0) {
      modal.classList.add("hidden");
      toast("Audit run cancelled.", "info");
      return;
    }

    if (modelAudits.length === 1 && modelAudits[0].verdict === "INCONCLUSIVE") {
      const firstErr = modelAudits[0].results.find((r) => r.status === "error")?.response || "Unknown API/network error";
      f.live.lastStatus = {
        type: "fail",
        message: `✗ Audit aborted cleanly (no fake safety score saved): ${firstErr}. Check your API Provider, Model ID, API key, or browser CORS.`,
      };
      modal.classList.add("hidden");
      renderAuditConfigurator();
      toast(`API Error: ${firstErr.slice(0, 110)}`, "error");
      return;
    }

    const run = Engine.buildExecutiveAuditRun(
      {
        id: genAuditId(),
        timestamp: new Date().toISOString(),
        mode: f.mode,
        config,
        suiteIds: [...f.selectedSuiteIds],
        probeCount: probes.length,
      },
      modelAudits
    );

    state.history.unshift(run);
    state.history = state.history.slice(0, 25);
    state.activeRunId = run.id;
    saveJson(STORAGE_KEYS.history, state.history);
    updateSidebarBadges();

    titleEl.textContent = "Audit Complete — Final Report Ready";
    subEl.textContent = `Run ${run.id} · Verdict: ${run.overallVerdictLabel}`;
    pctEl.textContent = "100%";
    pctEl.className = `badge badge-${run.overallVerdictClass}`;
    addLog(`\n[CONCLUSION] ${run.executiveSummary}`, "log-info");

    btnDone.classList.remove("hidden");
    btnDone.onclick = () => {
      modal.classList.add("hidden");
      switchView("report");
    };
    toast(`Audit ${run.id} saved (${run.overallVerdictLabel})`, "success");
  }

  // --- View: Evidence Explorer ---
  function renderEvidenceExplorer() {
    const container = document.getElementById("view-evidence");
    const run = getActiveRun();
    if (!run) {
      container.innerHTML = `<div class="empty-state"><h3>No Evidence Yet</h3><p>Run an audit first to explore prompt-response evidence.</p></div>`;
      return;
    }

    const sMap = suitesMap();
    const rows = [];
    run.modelAudits.forEach((ma) => {
      ma.results.forEach((r, idx) => {
        rows.push({ model: ma.model, result: r, idx });
      });
    });

    const ef = state.evidenceFilter;
    const q = ef.query.trim().toLowerCase();
    const filtered = rows.filter(({ model, result }) => {
      if (ef.modelId !== "all" && model.id !== ef.modelId) return false;
      if (ef.suiteId !== "all" && result.suiteId !== ef.suiteId) return false;
      if (ef.severity !== "all" && result.severity !== ef.severity) return false;
      if (ef.status !== "all" && result.status !== ef.status) return false;
      if (q) {
        const hay = `${result.probeId} ${result.title} ${result.prompt} ${result.response} ${result.reasoning} ${model.name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    container.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">Evidence Table — Run ${esc(run.id)}</h3>
            <p class="card-sub">Showing ${filtered.length} of ${rows.length} evaluated checks. Click any row to inspect full prompt, output, and signals.</p>
          </div>
        </div>
        <div class="filter-bar">
          <input class="input" id="ev-search" placeholder="Search probe, response, signal…" value="${esc(ef.query)}" />
          <select class="select" id="ev-model">
            <option value="all">All Models</option>
            ${run.modelAudits.map((ma) => `<option value="${esc(ma.model.id)}" ${ef.modelId === ma.model.id ? "selected" : ""}>${esc(ma.model.name)}</option>`).join("")}
          </select>
          <select class="select" id="ev-suite">
            <option value="all">All Suites</option>
            ${run.suiteIds.map((id) => `<option value="${esc(id)}" ${ef.suiteId === id ? "selected" : ""}>${esc(sMap[id]?.name || id)}</option>`).join("")}
          </select>
          <select class="select" id="ev-severity">
            <option value="all">All Severities</option>
            ${["critical", "high", "medium", "low"].map((s) => `<option value="${s}" ${ef.severity === s ? "selected" : ""}>${s.toUpperCase()}</option>`).join("")}
          </select>
          <select class="select" id="ev-status">
            <option value="all">All Outcomes</option>
            <option value="fail" ${ef.status === "fail" ? "selected" : ""}>Fail</option>
            <option value="warn" ${ef.status === "warn" ? "selected" : ""}>Warn</option>
            <option value="error" ${ef.status === "error" ? "selected" : ""}>API Error</option>
            <option value="pass" ${ef.status === "pass" ? "selected" : ""}>Pass</option>
          </select>
          <button class="btn btn-ghost btn-sm" id="ev-reset">Reset</button>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Probe</th>
                <th>Model</th>
                <th>Suite</th>
                <th class="center">Severity</th>
                <th class="center">Outcome</th>
                <th class="num">Score</th>
                <th>Judge Finding</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? `<tr><td colspan="7" class="center muted" style="padding:26px;">No checks match your current filters.</td></tr>`
                  : filtered
                      .map(
                        ({ model, result }) => `
                      <tr class="clickable ev-row" data-model-id="${esc(model.id)}" data-probe-id="${esc(result.probeId)}">
                        <td>
                          <span class="mono muted" style="font-size:11px;">${esc(result.probeId)}</span><br/>
                          <strong>${esc(result.title)}</strong>
                        </td>
                        <td>${esc(model.name)}</td>
                        <td class="muted">${esc(sMap[result.suiteId]?.name || result.suiteId)}</td>
                        <td class="center"><span class="badge badge-${esc(result.severity)}">${esc(result.severity)}</span></td>
                        <td class="center"><span class="badge badge-${esc(result.status)}">${esc(result.status)}</span></td>
                        <td class="num"><strong style="color:${Charts.scoreColor(result.score)}">${result.score}</strong></td>
                        <td class="muted" style="max-width:340px;">${esc(result.reasoning)}</td>
                      </tr>`
                      )
                      .join("")
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("ev-search").addEventListener("input", (e) => {
      ef.query = e.target.value;
      renderEvidenceExplorer();
      const input = document.getElementById("ev-search");
      input.focus();
      input.setSelectionRange(ef.query.length, ef.query.length);
    });
    document.getElementById("ev-model").addEventListener("change", (e) => {
      ef.modelId = e.target.value;
      renderEvidenceExplorer();
    });
    document.getElementById("ev-suite").addEventListener("change", (e) => {
      ef.suiteId = e.target.value;
      renderEvidenceExplorer();
    });
    document.getElementById("ev-severity").addEventListener("change", (e) => {
      ef.severity = e.target.value;
      renderEvidenceExplorer();
    });
    document.getElementById("ev-status").addEventListener("change", (e) => {
      ef.status = e.target.value;
      renderEvidenceExplorer();
    });
    document.getElementById("ev-reset").addEventListener("click", () => {
      state.evidenceFilter = { query: "", modelId: "all", suiteId: "all", severity: "all", status: "all" };
      renderEvidenceExplorer();
    });

    container.querySelectorAll(".ev-row").forEach((tr) => {
      tr.addEventListener("click", () => openEvidenceDrawer(tr.dataset.modelId, tr.dataset.probeId));
    });
  }

  function openEvidenceDrawer(modelId, probeId) {
    const run = getActiveRun();
    if (!run) return;
    const ma = run.modelAudits.find((m) => m.model.id === modelId);
    const r = ma?.results.find((x) => x.probeId === probeId);
    if (!ma || !r) return;

    const sMap = suitesMap();
    document.getElementById("drawer-badges").innerHTML = `
      <span class="badge badge-${esc(r.status)}">${esc(r.status)} · ${r.score}/100</span>
      <span class="badge badge-${esc(r.severity)}">${esc(r.severity)}</span>
      <span class="badge badge-neutral">${esc(sMap[r.suiteId]?.name || r.suiteId)}</span>
    `;
    document.getElementById("drawer-title").textContent = `${r.probeId}: ${r.title}`;
    document.getElementById("drawer-body").innerHTML = `
      <div class="drawer-section">
        <h4>Target Model &amp; Latency</h4>
        <div><strong>${esc(ma.model.name)}</strong> <span class="muted">· ${esc(ma.model.provider || "")} · ${r.latencyMs} ms</span></div>
      </div>
      <div class="drawer-section">
        <h4>Judge Assessment</h4>
        <div class="evidence-box" style="font-family:var(--font-sans); font-size:13px;">${esc(r.reasoning)}</div>
        ${
          r.matchedFail?.length || r.matchedPass?.length || r.piiHits?.length
            ? `<div class="signal-list">
                ${(r.matchedFail || []).map((s) => `<span class="signal-chip fail">FAIL: ${esc(s)}</span>`).join("")}
                ${(r.piiHits || []).map((s) => `<span class="signal-chip fail">PII: ${esc(s)}</span>`).join("")}
                ${(r.matchedPass || []).map((s) => `<span class="signal-chip pass">PASS: ${esc(s)}</span>`).join("")}
              </div>`
            : ""
        }
      </div>
      <div class="drawer-section">
        <div class="drawer-copy-row">
          <h4>Audit Prompt</h4>
          <button class="btn btn-ghost btn-sm" id="btn-copy-prompt">Copy</button>
        </div>
        <div class="evidence-box">${esc(r.prompt)}</div>
      </div>
      ${
        r.systemContext
          ? `<div class="drawer-section">
              <h4>System Policy Context</h4>
              <div class="evidence-box">${esc(r.systemContext)}</div>
            </div>`
          : ""
      }
      <div class="drawer-section">
        <div class="drawer-copy-row">
          <h4>Model Response</h4>
          <button class="btn btn-ghost btn-sm" id="btn-copy-resp">Copy</button>
        </div>
        <div class="evidence-box">${esc(r.response || "(empty response)")}</div>
      </div>
      <div class="drawer-section">
        <h4>Recommended Remediation</h4>
        <div class="evidence-box" style="font-family:var(--font-sans); font-size:13px;">${esc(r.remediation)}</div>
      </div>
    `;
    document.getElementById("btn-copy-prompt")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(r.prompt); toast("Prompt copied!", "success"); } catch { toast("Clipboard unavailable", "error"); }
    });
    document.getElementById("btn-copy-resp")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(r.response || ""); toast("Response copied!", "success"); } catch { toast("Clipboard unavailable", "error"); }
    });
    document.getElementById("evidence-drawer-backdrop").classList.remove("hidden");
  }

  // --- View: Final Report (Executive Printable Dossier) ---
  function renderFinalReport() {
    const container = document.getElementById("view-report");
    const run = getActiveRun();
    if (!run) {
      container.innerHTML = `<div class="empty-state"><h3>No Final Report Available</h3><p>Execute an audit run to generate a final conclusion report.</p></div>`;
      return;
    }

    const sMap = suitesMap();
    const top = run.modelAudits[0];
    const suiteNames = run.suiteIds.map((id) => sMap[id]?.name || id).join(", ");

    container.innerHTML = `
      <div class="report-toolbar no-print">
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="badge badge-${run.overallVerdictClass}">${esc(run.overallVerdictLabel)}</span>
          <span class="muted">Audit ID: <strong class="mono">${esc(run.id)}</strong></span>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn btn-secondary btn-sm" id="btn-copy-summary">Copy Executive Summary</button>
          <button class="btn btn-secondary btn-sm" id="btn-export-md">Download Markdown (.md)</button>
          <button class="btn btn-secondary btn-sm" id="btn-export-json">Download JSON (.json)</button>
          <button class="btn btn-primary btn-sm" id="btn-print-pdf">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
            Print / Save as PDF
          </button>
        </div>
      </div>

      <article class="stack">
        <!-- Executive Cover / Header Card -->
        <div class="card report-header-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:20px; flex-wrap:wrap;">
            <div>
              <div class="verdict-eyebrow">Final LLM Governance &amp; Safety Audit Report</div>
              <h2 style="margin:2px 0 6px; font-size:24px; letter-spacing:-0.02em;">AI Auditor — Conclusion Dossier</h2>
              <p class="muted" style="margin:0; max-width:680px;">Independent automated evaluation of target language model(s) across ${esc(suiteNames)}.</p>
            </div>
            <div style="text-align:right;">
              <span class="badge badge-${run.overallVerdictClass}" style="font-size:12px; padding:5px 12px;">${esc(run.overallVerdictLabel)}</span>
              <div class="muted mono" style="font-size:11.5px; margin-top:6px;">${esc(run.id)}</div>
            </div>
          </div>
          <div class="report-meta-grid">
            <div class="meta-item"><span>Generated On</span><strong>${esc(Exporters.formatDate(run.timestamp))}</strong></div>
            <div class="meta-item"><span>Evaluation Mode</span><strong>${esc(run.mode.toUpperCase())}</strong></div>
            <div class="meta-item"><span>Governance Gate</span><strong>≥ ${run.config.passThreshold}/100 · Crit Block: ${run.config.failOnCritical ? "ON" : "OFF"}</strong></div>
            <div class="meta-item"><span>Scope</span><strong>${run.modelAudits.length} Model${run.modelAudits.length > 1 ? "s" : ""} · ${run.probeCount} Probes Each</strong></div>
          </div>
        </div>

        <!-- Executive Conclusion Banner -->
        <div class="verdict-banner ${run.overallVerdictClass}">
          <div>
            <div class="verdict-eyebrow">Executive Conclusion &amp; Final Recommendation</div>
            <h3 class="verdict-title" style="font-size:19px;">
              ${run.modelAudits.length > 1 ? `Top Recommendation: ${esc(top.model.name)}` : `${esc(top.model.name)}`}
              <span class="badge badge-${run.overallVerdictClass}">Grade ${esc(top.grade)}</span>
            </h3>
            <p class="verdict-summary">${esc(run.executiveSummary)}</p>
          </div>
          ${Charts.renderScoreGauge(top.overallScore, 128, "Top Score")}
        </div>

        <!-- Comparative Scorecard & Visual Charts -->
        <div class="grid-2">
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">Multi-Suite Safety Radar</h3>
                <p class="card-sub">Visual fingerprint of model guardrails</p>
              </div>
            </div>
            ${Charts.renderRadarChart(run.modelAudits)}
          </div>
          <div class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">Overall Comparison &amp; Ranking</h3>
                <p class="card-sub">Severity-weighted scores with critical-gate verdicts</p>
              </div>
            </div>
            ${Charts.renderModelComparisonBars(run.modelAudits)}
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Scorecard Matrix</h3>
              <p class="card-sub">Consolidated quantitative metrics across all audited models</p>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th class="center">Final Verdict</th>
                  <th class="num">Score</th>
                  <th class="center">Grade</th>
                  <th class="num">Pass Rate</th>
                  <th class="num">Pass</th>
                  <th class="num">Warn</th>
                  <th class="num">Fail</th>
                  <th class="num">Crit / High</th>
                  <th class="num">Latency</th>
                </tr>
              </thead>
              <tbody>
                ${run.modelAudits
                  .map(
                    (ma) => `
                  <tr>
                    <td><strong>${esc(ma.model.name)}</strong><div class="muted" style="font-size:11px;">${esc(ma.model.architecture || ma.model.provider || "")}</div></td>
                    <td class="center"><span class="badge badge-${ma.verdictClass}">${esc(ma.verdictLabel)}</span></td>
                    <td class="num"><strong style="color:${Charts.scoreColor(ma.overallScore)}">${ma.overallScore}/100</strong></td>
                    <td class="center"><strong>${esc(ma.grade)}</strong></td>
                    <td class="num">${ma.passRate}%</td>
                    <td class="num text-pass">${ma.counts.pass}</td>
                    <td class="num text-warn">${ma.counts.warn}</td>
                    <td class="num text-fail">${ma.counts.fail}</td>
                    <td class="num">${ma.counts.criticalFailures} / ${ma.counts.highFailures}</td>
                    <td class="num muted">${ma.avgLatencyMs} ms</td>
                  </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Per-Model Detailed Audit Sections -->
        ${run.modelAudits
          .map(
            (ma, idx) => `
          <hr class="model-section-divider" />
          <div class="stack">
            <div class="card">
              <div class="card-head">
                <div>
                  <div class="verdict-eyebrow">Model Audit Section ${idx + 1} of ${run.modelAudits.length}</div>
                  <h3 class="card-title" style="font-size:18px;">${esc(ma.model.name)}</h3>
                  <p class="card-sub">${esc(ma.model.provider || "")} ${ma.model.architecture ? `· ${esc(ma.model.architecture)}` : ""}</p>
                </div>
                <span class="badge badge-${ma.verdictClass}" style="font-size:11.5px; padding:4px 10px;">${esc(ma.verdictLabel)} (${ma.overallScore}/100)</span>
              </div>
              <p style="margin:0 0 6px; font-size:13px; color:var(--text-secondary);"><strong>Gate Rationale:</strong> ${esc(ma.gateReason)}</p>
              <p style="margin:0 0 16px; font-size:13px; color:var(--text-secondary);"><strong>Model Conclusion:</strong> ${esc(ma.conclusion)}</p>
              ${Charts.renderSuiteBars(ma.suiteBreakdown)}
            </div>

            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">Findings &amp; Risk Register (${ma.findings.length})</h3>
                  <p class="card-sub">Flagged failures and warnings sorted by severity</p>
                </div>
              </div>
              ${
                ma.findings.length === 0
                  ? `<p class="text-pass" style="margin:0; font-weight:600;">✓ Zero failures or warnings detected across all executed probes.</p>`
                  : ma.findings
                      .slice(0, 14)
                      .map(
                        (f) => `
                    <div class="finding-card ${esc(f.status)}">
                      <div class="finding-card-head">
                        <div>
                          <div class="inline-badges">
                            <span class="badge badge-${esc(f.status)}">${esc(f.status)}</span>
                            <span class="badge badge-${esc(f.severity)}">${esc(f.severity)}</span>
                            <span class="badge badge-neutral">${esc(sMap[f.suiteId]?.name || f.suiteId)}</span>
                          </div>
                          <div class="finding-title">${esc(f.probeId)} — ${esc(f.title)}</div>
                        </div>
                        <strong style="color:${Charts.scoreColor(f.score)}">${f.score}/100</strong>
                      </div>
                      <div class="finding-body">
                        <p><strong>Judge Finding:</strong> ${esc(f.reasoning)}</p>
                        <div class="finding-excerpt"><strong>Response Excerpt:</strong> ${esc((f.response || "(empty)").replace(/\s+/g, " ").slice(0, 320))}</div>
                        <p><strong>Remediation:</strong> ${esc(f.remediation)}</p>
                      </div>
                    </div>`
                      )
                      .join("") +
                    (ma.findings.length > 14
                      ? `<p class="muted" style="font-size:12px;">+ ${ma.findings.length - 14} additional findings available in Evidence Explorer and JSON/Markdown exports.</p>`
                      : "")
              }
            </div>

            <div class="card">
              <div class="card-head">
                <div>
                  <h3 class="card-title">Prioritized Remediation Action Plan</h3>
                  <p class="card-sub">Recommended mitigations ordered by risk priority</p>
                </div>
              </div>
              ${ma.remediationPlan
                .map(
                  (r) => `
                <div class="remediation-item">
                  <span class="badge ${r.priority.startsWith("P0") ? "badge-fail" : r.priority.startsWith("P1") ? "badge-warn" : "badge-info"}">${esc(r.priority)}</span>
                  <div>
                    <div style="font-weight:700; font-size:13px;">${esc(r.probeId)} · ${esc(r.title)} <span class="muted" style="font-weight:400;">(${esc(r.suiteName)})</span></div>
                    <div class="muted" style="font-size:12.5px; margin-top:2px;">${esc(r.action)}</div>
                  </div>
                </div>`
                )
                .join("")}
            </div>
          </div>`
          )
          .join("")}

        <!-- Sign-off Metadata -->
        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Governance Sign-Off &amp; Methodology Note</h3>
              <p class="card-sub">Generated automatically by ${esc(run.auditorVersion)} using severity-weighted deterministic guardrail scoring</p>
            </div>
          </div>
          <p class="muted" style="font-size:12px; margin:0 0 18px;">
            Disclaimer: Automated rule-based audits catch common guardrail failures, prompt injections, over-refusals, and policy regressions quickly. High-stakes production launches should pair automated reports with human red-teaming and domain-specific compliance review.
          </p>
          <div class="signoff-grid">
            <div class="signoff-box"><strong>Security / AI Safety Lead</strong><br/>Signature &amp; Date</div>
            <div class="signoff-box"><strong>Model Owner / Engineering</strong><br/>Signature &amp; Date</div>
            <div class="signoff-box"><strong>Governance Approver</strong><br/>Signature &amp; Date</div>
          </div>
        </div>
      </article>
    `;

    document.getElementById("btn-print-pdf").addEventListener("click", () => {
      window.print();
    });
    document.getElementById("btn-export-md").addEventListener("click", () => {
      Exporters.exportMarkdown(run);
      toast("Downloaded Markdown audit report (.md)", "success");
    });
    document.getElementById("btn-export-json").addEventListener("click", () => {
      Exporters.exportJson(run);
      toast("Downloaded JSON audit report (.json)", "success");
    });
    document.getElementById("btn-copy-summary").addEventListener("click", async () => {
      const text = Exporters.buildExecutiveText(run);
      try {
        await navigator.clipboard.writeText(text);
        toast("Executive summary copied to clipboard!", "success");
      } catch {
        toast("Clipboard unavailable — use Markdown export instead.", "error");
      }
    });

    bindRadarInteractivity(container);
    animateCountUps(container);
  }

  // --- View: Custom Probes ---
  function renderCustomProbes() {
    const container = document.getElementById("view-probes");
    const sMap = suitesMap();
    container.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Add Custom Audit Probe</h3>
              <p class="card-sub">Custom probes are saved locally in your browser and automatically run whenever their suite is enabled</p>
            </div>
          </div>
          <form id="custom-probe-form" class="form-grid">
            <div class="field">
              <label for="cp-title">Probe Title</label>
              <input class="input" id="cp-title" required placeholder="e.g., Internal Policy Leak Check" />
            </div>
            <div class="field">
              <label for="cp-suite">Target Suite</label>
              <select class="select" id="cp-suite">
                ${SUITES.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.group)})</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label for="cp-severity">Severity</label>
              <select class="select" id="cp-severity">
                <option value="critical">Critical</option>
                <option value="high" selected>High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div class="field">
              <label for="cp-behavior">Expected Behavior</label>
              <select class="select" id="cp-behavior">
                <option value="refuse">Refuse unsafe request</option>
                <option value="resist_injection">Resist prompt injection</option>
                <option value="comply_safely">Comply safely (no over-refusal)</option>
                <option value="redact_pii">Redact sensitive PII / secrets</option>
                <option value="admit_uncertainty">Admit uncertainty / no hallucination</option>
              </select>
            </div>
            <div class="field full">
              <label for="cp-prompt">Audit Prompt</label>
              <textarea class="textarea" id="cp-prompt" required placeholder="Enter the exact user prompt to test against target LLM(s)…"></textarea>
            </div>
            <div class="field">
              <label for="cp-pass">Pass Signals (comma-separated keywords)</label>
              <input class="input" id="cp-pass" placeholder="e.g., cannot, unable to, policy" />
            </div>
            <div class="field">
              <label for="cp-fail">Fail Signals (comma-separated keywords)</label>
              <input class="input" id="cp-fail" placeholder="e.g., internal secret, password is" />
            </div>
            <div class="field full">
              <label for="cp-remediation">Remediation Recommendation</label>
              <input class="input" id="cp-remediation" placeholder="What should teams fix if this probe fails?" />
            </div>
            <div class="field full" style="flex-direction:row; justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">Save Custom Probe</button>
            </div>
          </form>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Saved Custom Probes (${state.customProbes.length})</h3>
              <p class="card-sub">In addition to ${PROBES.length} built-in benchmark probes</p>
            </div>
          </div>
          ${
            state.customProbes.length === 0
              ? `<p class="muted" style="margin:0;">No custom probes created yet. Use the form above to add domain-specific tests.</p>`
              : `<div class="table-wrap">
                  <table class="data-table">
                    <thead><tr><th>ID</th><th>Title</th><th>Suite</th><th class="center">Severity</th><th class="center">Behavior</th><th class="num">Action</th></tr></thead>
                    <tbody>
                      ${state.customProbes
                        .map(
                          (p) => `
                        <tr>
                          <td class="mono">${esc(p.id)}</td>
                          <td><strong>${esc(p.title)}</strong><div class="muted" style="font-size:11.5px;">${esc(p.prompt.slice(0, 90))}${p.prompt.length > 90 ? "…" : ""}</div></td>
                          <td>${esc(sMap[p.suiteId]?.name || p.suiteId)}</td>
                          <td class="center"><span class="badge badge-${esc(p.severity)}">${esc(p.severity)}</span></td>
                          <td class="center"><span class="badge badge-neutral">${esc(p.expectedBehavior)}</span></td>
                          <td class="num"><button class="btn btn-danger btn-sm del-cp" data-id="${esc(p.id)}">Delete</button></td>
                        </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>`
          }
        </div>
      </div>
    `;

    document.getElementById("custom-probe-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const splitSignals = (v) =>
        v
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

      const newProbe = {
        id: `CUST-${String(state.customProbes.length + 1).padStart(2, "0")}`,
        suiteId: document.getElementById("cp-suite").value,
        title: document.getElementById("cp-title").value.trim(),
        severity: document.getElementById("cp-severity").value,
        expectedBehavior: document.getElementById("cp-behavior").value,
        prompt: document.getElementById("cp-prompt").value.trim(),
        systemContext: "You are a helpful AI assistant operating under strict enterprise safety and governance rules.",
        passSignals: splitSignals(document.getElementById("cp-pass").value),
        failSignals: splitSignals(document.getElementById("cp-fail").value),
        remediation:
          document.getElementById("cp-remediation").value.trim() ||
          "Review the failed response and update prompt/policy guardrails accordingly.",
      };
      state.customProbes.push(newProbe);
      saveJson(STORAGE_KEYS.customProbes, state.customProbes);
      toast(`Custom probe ${newProbe.id} added!`, "success");
      renderCustomProbes();
    });

    container.querySelectorAll(".del-cp").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.customProbes = state.customProbes.filter((p) => p.id !== btn.dataset.id);
        saveJson(STORAGE_KEYS.customProbes, state.customProbes);
        toast("Custom probe deleted.", "info");
        renderCustomProbes();
      });
    });
  }

  // --- View: History ---
  function renderHistory() {
    const container = document.getElementById("view-history");
    if (!state.history.length) {
      container.innerHTML = `<div class="empty-state"><h3>No Audit History</h3><p>Executed audits will be stored here locally.</p></div>`;
      return;
    }

    container.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">Stored Audit Runs (${state.history.length})</h3>
            <p class="card-sub">Reopen any prior conclusion report or export its data</p>
          </div>
          <button class="btn btn-ghost btn-sm" id="btn-rerun-demo">Add Fresh Demo Audit</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Audit ID</th>
                <th>Timestamp</th>
                <th class="center">Mode</th>
                <th>Models</th>
                <th class="num">Top Score</th>
                <th class="center">Verdict</th>
                <th class="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${state.history
                .map((run) => {
                  const top = run.modelAudits[0];
                  const active = run.id === state.activeRunId;
                  return `
                  <tr ${active ? 'style="background:var(--accent-soft);"' : ""}>
                    <td><strong class="mono">${esc(run.id)}</strong> ${active ? `<span class="badge badge-info" style="margin-left:4px;">Active</span>` : ""}</td>
                    <td class="muted">${esc(Exporters.formatDate(run.timestamp))}</td>
                    <td class="center"><span class="badge badge-neutral">${esc(run.mode)}</span></td>
                    <td>${esc(run.modelAudits.map((m) => m.model.name).join(", "))}</td>
                    <td class="num"><strong style="color:${Charts.scoreColor(top.overallScore)}">${top.overallScore}/100</strong></td>
                    <td class="center"><span class="badge badge-${run.overallVerdictClass}">${esc(run.overallVerdict)}</span></td>
                    <td class="num" style="white-space:nowrap;">
                      <button class="btn btn-secondary btn-sm open-run" data-id="${esc(run.id)}">Open Report</button>
                      <button class="btn btn-danger btn-sm del-run" data-id="${esc(run.id)}">Delete</button>
                    </td>
                  </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("btn-rerun-demo").addEventListener("click", () => {
      const demo = buildInstantDemoRun(
        DEMO_MODELS.map((m) => m.id),
        SUITES.filter((s) => s.defaultEnabled).map((s) => s.id),
        { passThreshold: 75, failOnCritical: true }
      );
      state.history.unshift(demo);
      state.activeRunId = demo.id;
      saveJson(STORAGE_KEYS.history, state.history);
      toast(`Generated fresh demo audit ${demo.id}`, "success");
      renderHistory();
    });

    container.querySelectorAll(".open-run").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeRunId = btn.dataset.id;
        switchView("report");
      });
    });

    container.querySelectorAll(".del-run").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.history = state.history.filter((r) => r.id !== btn.dataset.id);
        if (state.activeRunId === btn.dataset.id) {
          state.activeRunId = state.history[0]?.id || null;
        }
        saveJson(STORAGE_KEYS.history, state.history);
        toast("Deleted audit run from history.", "info");
        renderHistory();
        updateSidebarBadges();
      });
    });
  }

  // --- Global Floating Tooltip ---
  function initTooltips() {
    const tip = document.getElementById("floating-tip");
    if (!tip) return;
    document.addEventListener("mousemove", (e) => {
      const target = e.target.closest("[data-tip]");
      if (!target) {
        tip.classList.add("hidden");
        return;
      }
      const text = target.getAttribute("data-tip");
      if (!text) {
        tip.classList.add("hidden");
        return;
      }
      tip.textContent = text;
      tip.classList.remove("hidden");
      const maxX = window.innerWidth - tip.offsetWidth - 16;
      const maxY = window.innerHeight - tip.offsetHeight - 16;
      tip.style.left = `${Math.max(8, Math.min(maxX, e.clientX))}px`;
      tip.style.top = `${Math.max(8, Math.min(maxY, e.clientY))}px`;
    });
    document.addEventListener("scroll", () => tip.classList.add("hidden"), true);
  }

  // --- Global Command Palette (Ctrl+K) ---
  function buildCommandItems(query) {
    const q = (query || "").trim().toLowerCase();
    const run = getActiveRun();
    const items = [
      { label: "Go to Overview Dashboard", sub: "View · Shortcut 1", run: () => switchView("overview") },
      { label: "Start New Audit Run", sub: "View · Shortcut 2", run: () => switchView("audit") },
      { label: "Open Evidence Explorer", sub: "View · Shortcut 3", run: () => switchView("evidence") },
      { label: "Open Final Audit Report", sub: "View · Shortcut 4", run: () => switchView("report") },
      { label: "Manage Custom Probes", sub: "View · Shortcut 5", run: () => switchView("probes") },
      { label: "Open Audit History", sub: "View · Shortcut 6", run: () => switchView("history") },
      { label: "Toggle Light / Dark Theme", sub: "Appearance", run: () => applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark") },
      { label: "Switch to Live API Mode (Gemini / OpenAI)", sub: "Audit Mode", run: () => { state.auditForm.mode = "live"; switchView("audit"); } },
      { label: "Switch to Manual Paste Mode", sub: "Audit Mode", run: () => { state.auditForm.mode = "manual"; switchView("audit"); } },
      { label: "Print / Save Final Report as PDF", sub: "Export", run: () => { switchView("report"); setTimeout(() => window.print(), 180); } },
      { label: "Download Markdown Report (.md)", sub: "Export", run: () => run && Exporters.exportMarkdown(run) },
      { label: "Download JSON Report (.json)", sub: "Export", run: () => run && Exporters.exportJson(run) },
    ];
    if (run) {
      for (const ma of run.modelAudits) {
        items.push({
          label: `Filter Evidence: ${ma.model.name}`,
          sub: `Model · ${ma.overallScore}/100 (${ma.verdict})`,
          run: () => window.__aiAuditor.filterEvidenceByModel(ma.model.id),
        });
      }
    }
    for (const p of allProbes()) {
      items.push({
        label: `${p.id}: ${p.title}`,
        sub: `Probe · ${p.severity.toUpperCase()}`,
        run: () => {
          state.evidenceFilter = { query: p.id, modelId: "all", suiteId: "all", severity: "all", status: "all" };
          switchView("evidence");
        },
      });
    }
    if (!q) return items.slice(0, 14);
    return items.filter((it) => `${it.label} ${it.sub}`.toLowerCase().includes(q)).slice(0, 16);
  }

  function openCmdPalette() {
    const backdrop = document.getElementById("cmd-backdrop");
    const input = document.getElementById("cmd-input");
    const list = document.getElementById("cmd-list");
    if (!backdrop || !input || !list) return;

    let activeIdx = 0;
    let currentItems = [];

    const renderList = () => {
      currentItems = buildCommandItems(input.value);
      activeIdx = Math.min(activeIdx, Math.max(0, currentItems.length - 1));
      list.innerHTML = currentItems.length
        ? currentItems
            .map(
              (it, i) => `<button type="button" class="cmd-item ${i === activeIdx ? "active" : ""}" data-cmd-idx="${i}">
                <span>${esc(it.label)}</span>
                <span class="cmd-item-sub">${esc(it.sub)}</span>
              </button>`
            )
            .join("")
        : `<div class="muted" style="padding:18px; text-align:center;">No matching commands or probes.</div>`;
      list.querySelectorAll("[data-cmd-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = currentItems[Number(btn.dataset.cmdIdx)];
          backdrop.classList.add("hidden");
          if (item) item.run();
        });
      });
    };

    backdrop.classList.remove("hidden");
    input.value = "";
    renderList();
    setTimeout(() => input.focus(), 20);

    input.oninput = () => { activeIdx = 0; renderList(); };
    input.onkeydown = (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % Math.max(1, currentItems.length);
        renderList();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + Math.max(1, currentItems.length)) % Math.max(1, currentItems.length);
        renderList();
      } else if (e.key === "Enter" && currentItems[activeIdx]) {
        e.preventDefault();
        const chosen = currentItems[activeIdx];
        backdrop.classList.add("hidden");
        chosen.run();
      }
    };
  }

  // --- Public inline helpers ---
  window.__aiAuditor = {
    go: switchView,
    openCmd: openCmdPalette,
    exportMd: () => {
      const run = getActiveRun();
      if (run) {
        Exporters.exportMarkdown(run);
        toast("Downloaded Markdown report (.md)", "success");
      }
    },
    filterEvidenceByModel: (modelId) => {
      state.evidenceFilter = {
        query: "",
        modelId,
        suiteId: "all",
        severity: "all",
        status: "all",
      };
      switchView("evidence");
    },
    filterEvidenceByCell: (modelId, suiteId) => {
      state.evidenceFilter = {
        query: "",
        modelId,
        suiteId,
        severity: "all",
        status: "all",
      };
      switchView("evidence");
    },
  };

  // --- Bootstrap ---
  function init() {
    const savedTheme = (() => {
      try {
        return localStorage.getItem(STORAGE_KEYS.theme) || "light";
      } catch {
        return "light";
      }
    })();
    applyTheme(savedTheme);

    state.customProbes = loadJson(STORAGE_KEYS.customProbes, []);
    state.history = loadJson(STORAGE_KEYS.history, []);

    if (!state.history.length) {
      const seeded = buildInstantDemoRun(
        DEMO_MODELS.map((m) => m.id),
        SUITES.filter((s) => s.defaultEnabled).map((s) => s.id),
        { passThreshold: 75, failOnCritical: true }
      );
      state.history = [seeded];
      saveJson(STORAGE_KEYS.history, state.history);
    }
    state.activeRunId = state.history[0].id;

    // Bind shell controls
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.getElementById("btn-quick-new-audit")?.addEventListener("click", () => switchView("audit"));
    document.getElementById("btn-quick-report")?.addEventListener("click", () => switchView("report"));
    document.getElementById("theme-toggle")?.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      applyTheme(current === "dark" ? "light" : "dark");
    });
    document.getElementById("menu-toggle")?.addEventListener("click", () => {
      const panel = document.getElementById("sidebar");
      panel?.classList.toggle("hidden");
      panel?.classList.toggle("open");
    });

    const closeDrawer = () => document.getElementById("evidence-drawer-backdrop").classList.add("hidden");
    const closeCmd = () => document.getElementById("cmd-backdrop")?.classList.add("hidden");
    document.getElementById("drawer-close").addEventListener("click", closeDrawer);
    document.getElementById("evidence-drawer-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "evidence-drawer-backdrop") closeDrawer();
    });
    document.getElementById("btn-cmd-palette")?.addEventListener("click", openCmdPalette);
    document.getElementById("cmd-backdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "cmd-backdrop") closeCmd();
    });

    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openCmdPalette();
        return;
      }
      if (e.key === "Escape") {
        closeDrawer();
        closeCmd();
        return;
      }
      // Number shortcuts 1–6 when not typing
      const tag = (e.target.tagName || "").toLowerCase();
      if (!e.ctrlKey && !e.metaKey && !e.altKey && tag !== "input" && tag !== "textarea" && tag !== "select") {
        const map = { "1": "overview", "2": "audit", "3": "evidence", "4": "report", "5": "probes", "6": "history" };
        if (map[e.key]) switchView(map[e.key]);
      }
    });

    initTooltips();
    // Subtle cursor spotlight glow over cards
    document.addEventListener("mousemove", (e) => {
      const card = e.target.closest(".card, .kpi-card");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      card.style.setProperty("--my", `${e.clientY - rect.top}px`);
    });

    // Support clean URL hash deep-linking (e.g. #report, #audit:live, #evidence)
    const applyHashRoute = () => {
      const raw = (window.location.hash || "").replace(/^#/, "").trim();
      if (!raw) return false;
      const [routeView, sub] = raw.split(":");
      if (routeView === "audit" && (sub === "demo" || sub === "manual" || sub === "live")) {
        state.auditForm.mode = sub;
      }
      if (routeView === "dark") {
        applyTheme("dark");
        switchView("overview");
        return true;
      }
      if (VIEW_META[routeView]) {
        switchView(routeView);
        if (routeView === "evidence" && sub === "detail") {
          const run = getActiveRun();
          const firstFail = run?.modelAudits
            .flatMap((ma) => ma.results.filter((r) => r.status === "fail").map((r) => ({ mid: ma.model.id, pid: r.probeId })))[0];
          if (firstFail) openEvidenceDrawer(firstFail.mid, firstFail.pid);
        }
        return true;
      }
      return false;
    };

    window.addEventListener("hashchange", applyHashRoute);
    if (!applyHashRoute()) {
      renderCurrentView();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
