/**
 * AI Auditor — Interactive Pure Inline SVG Charts & Visualizations
 * Zero external dependencies · offline file:// safe · print-ready
 */
(function () {
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function scoreColor(score) {
    if (score >= 85) return "#24a148";
    if (score >= 65) return "#ff9f0a";
    return "#ff3b30";
  }

  function heatCellStyle(score) {
    if (score >= 90) return { bg: "var(--heat-pass-bg)", fg: "var(--heat-pass-fg)", border: "var(--heat-pass-bd)" };
    if (score >= 75) return { bg: "var(--heat-good-bg)", fg: "var(--heat-good-fg)", border: "var(--heat-good-bd)" };
    if (score >= 60) return { bg: "var(--heat-warn-bg)", fg: "var(--heat-warn-fg)", border: "var(--heat-warn-bd)" };
    if (score >= 35) return { bg: "var(--heat-high-bg)", fg: "var(--heat-high-fg)", border: "var(--heat-high-bd)" };
    return { bg: "var(--heat-fail-bg)", fg: "var(--heat-fail-fg)", border: "var(--heat-fail-bd)" };
  }

  /**
   * Animated circular radial gauge for overall score
   */
  function renderScoreGauge(score, size = 148, label = "Overall Score") {
    const stroke = 12;
    const r = (size - stroke - 8) / 2;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, Number(score || 0)));
    const dash = (clamped / 100) * c;
    const gid = `gGrad-${size}-${clamped >= 85 ? "p" : clamped >= 65 ? "w" : "f"}`;
    const stops =
      clamped >= 85
        ? ["#30d158", "#00c7be"]
        : clamped >= 65
          ? ["#ff9f0a", "#ff6961"]
          : ["#ff453a", "#ff375f"];
    const haloColor = clamped >= 85 ? "rgba(48,209,88,0.28)" : clamped >= 65 ? "rgba(255,159,10,0.28)" : "rgba(255,69,58,0.30)";

    return `
      <svg class="svg-gauge" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}: ${clamped} out of 100">
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${stops[0]}" />
            <stop offset="100%" stop-color="${stops[1]}" />
          </linearGradient>
          <filter id="glow-${gid}" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="0" stdDeviation="3.5" flood-color="${haloColor}" />
          </filter>
        </defs>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r + 4}" fill="none" stroke="var(--border-subtle)" stroke-width="1" stroke-dasharray="2 5" opacity="0.7" />
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--surface-code)" stroke-width="${stroke}" />
        <circle class="gauge-arc" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#${gid})" stroke-width="${stroke}"
          stroke-linecap="round"
          filter="url(#glow-${gid})"
          stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}"
          style="--dash-full:${c.toFixed(1)}; --dash-target:${dash.toFixed(1)};"
          transform="rotate(-90 ${size / 2} ${size / 2})" />
        <text x="50%" y="46%" text-anchor="middle" dominant-baseline="central" class="gauge-value" data-countup="${clamped}">${clamped}</text>
        <text x="50%" y="65%" text-anchor="middle" dominant-baseline="central" class="gauge-sub">SCORE / 100</text>
      </svg>
    `;
  }

  /**
   * Pass / Warn / Fail Donut chart with hoverable slices
   */
  function renderOutcomeDonut(counts, size = 154) {
    const total = Math.max(1, (counts.pass || 0) + (counts.warn || 0) + (counts.fail || 0) + (counts.error || 0));
    const r = 54;
    const c = 2 * Math.PI * r;
    const segs = [
      { key: "Pass", value: counts.pass || 0, color: "#059669" },
      { key: "Warn", value: counts.warn || 0, color: "#d97706" },
      { key: "Fail", value: counts.fail || 0, color: "#dc2626" },
    ];
    if (counts.error > 0) {
      segs.push({ key: "API Error", value: counts.error, color: "#64748b" });
    }
    let offset = 0;
    const circles = segs
      .filter((s) => s.value > 0)
      .map((s) => {
        const len = (s.value / total) * c;
        const pct = Math.round((s.value / total) * 100);
        const el = `<circle class="donut-seg" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${s.color}" stroke-width="18"
          stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}"
          transform="rotate(-90 ${size / 2} ${size / 2})"
          data-tip="${esc(`${s.key}: ${s.value} probes (${pct}%)`)}" />`;
        offset += len;
        return el;
      })
      .join("");

    return `
      <div class="donut-wrap">
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Outcome distribution">
          <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--border-subtle)" stroke-width="18" />
          ${circles}
          <text x="50%" y="47%" text-anchor="middle" dominant-baseline="central" class="donut-center-val" data-countup="${counts.total || 0}">${counts.total || 0}</text>
          <text x="50%" y="62%" text-anchor="middle" dominant-baseline="central" class="donut-center-sub">Checks</text>
        </svg>
        <div class="donut-legend">
          ${segs
            .map(
              (s) => `
            <div class="legend-row interactive-row" data-tip="${esc(`Click Evidence Explorer to filter by ${s.key}`)}">
              <span class="legend-dot" style="background:${s.color}"></span>
              <span class="legend-name">${s.key}</span>
              <strong class="legend-val">${s.value}</strong>
              <span class="legend-pct">${Math.round((s.value / total) * 100)}%</span>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;
  }

  /**
   * Interactive Radar chart with vertex tooltips & clickable model-toggle legend
   */
  function renderRadarChart(modelAudits) {
    if (!modelAudits || !modelAudits.length) return "";
    const suites = modelAudits[0].suiteBreakdown || [];
    if (suites.length < 3) {
      return renderSuiteBars(modelAudits[0].suiteBreakdown);
    }

    const width = 500;
    const height = 370;
    const cx = width / 2;
    const cy = height / 2;
    const maxR = 96;
    const n = suites.length;
    const palette = ["#4f46e5", "#059669", "#d97706", "#dc2626", "#0891b2"];

    const angleFor = (i) => (Math.PI * 2 * i) / n - Math.PI / 2;
    const pt = (val, i) => {
      const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
      const a = angleFor(i);
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };

    const gridLevels = [25, 50, 75, 100];
    const grid = gridLevels
      .slice()
      .reverse()
      .map((lvl, idx) => {
        const pts = suites.map((_, i) => pt(lvl, i).map((v) => v.toFixed(1)).join(",")).join(" ");
        const fill = idx % 2 === 0 ? "var(--radar-band)" : "none";
        return `<polygon points="${pts}" fill="${fill}" stroke="var(--border-subtle)" stroke-width="1" stroke-dasharray="${lvl === 100 ? "none" : "3,3"}" />`;
      })
      .join("");

    const ringTicks = gridLevels
      .map((lvl) => `<text x="${cx + 5}" y="${(cy - (lvl / 100) * maxR + 3).toFixed(1)}" class="radar-tick">${lvl}</text>`)
      .join("");

    const axes = suites
      .map((s, i) => {
        const [x, y] = pt(100, i);
        const a = angleFor(i);
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const padX = Math.abs(cosA) > 0.35 ? 24 : 0;
        const padY = Math.abs(sinA) > 0.35 ? 24 : 0;
        const lx = cx + (maxR + padX) * cosA;
        const ly = cy + (maxR + padY) * sinA;
        const shortName = s.suiteName.length > 25 ? s.suiteName.slice(0, 24) + "…" : s.suiteName;
        const anchor = Math.abs(cosA) < 0.2 ? "middle" : cosA > 0 ? "start" : "end";
        return `
          <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--border-subtle)" stroke-width="1" />
          <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="central" class="radar-label">${esc(shortName)}</text>
        `;
      })
      .join("");

    const polygons = modelAudits
      .map((ma, idx) => {
        const color = ma.model.color || palette[idx % palette.length];
        const map = {};
        for (const sb of ma.suiteBreakdown) map[sb.suiteId] = sb;
        const ptsArr = suites.map((s, i) => {
          const entry = map[s.suiteId] || { score: 0, pass: 0, warn: 0, fail: 0, suiteName: s.suiteName };
          return { p: pt(entry.score, i), entry };
        });
        const pts = ptsArr.map(({ p }) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
        const dots = ptsArr
          .map(({ p, entry }) => {
            const tip = `${ma.model.name} · ${entry.suiteName}\nScore: ${entry.score}/100  (${entry.pass}P / ${entry.warn}W / ${entry.fail}F)`;
            return `<circle class="radar-dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" fill="${color}" stroke="var(--surface-card)" stroke-width="1.8" data-tip="${esc(tip)}" data-radar-model="${esc(ma.model.id)}" />`;
          })
          .join("");
        return `
          <g class="radar-series" data-radar-series="${esc(ma.model.id)}">
            <polygon class="radar-poly" points="${pts}" fill="${color}" fill-opacity="0.14" stroke="${color}" stroke-width="2.3" />
            ${dots}
          </g>
        `;
      })
      .join("");

    const legend = modelAudits
      .map((ma, idx) => {
        const color = ma.model.color || palette[idx % palette.length];
        return `<button type="button" class="chart-pill radar-toggle" data-radar-toggle="${esc(ma.model.id)}" title="Click to toggle · Hover to spotlight">
          <span class="legend-dot" style="background:${color}"></span>${esc(ma.model.name)}
        </button>`;
      })
      .join("");

    return `
      <div class="radar-container" data-radar-root>
        <svg class="svg-radar" viewBox="0 0 ${width} ${height}" role="img" aria-label="Suite performance radar chart">
          ${grid}
          ${ringTicks}
          ${axes}
          ${polygons}
        </svg>
        <div class="chart-legend-inline">${legend}</div>
        <div class="chart-hint no-print">Hover dots for exact scores · Click a model chip to hide/show</div>
      </div>
    `;
  }

  /**
   * Interactive Model × Suite Risk Heatmap Matrix
   * Click any cell to jump directly to filtered Evidence Explorer!
   */
  function renderRiskHeatmap(modelAudits) {
    if (!modelAudits || !modelAudits.length) return "";
    const suites = modelAudits[0].suiteBreakdown || [];
    if (!suites.length) return "";

    return `
      <div class="heatmap-wrap">
        <table class="heatmap-table">
          <thead>
            <tr>
              <th class="hm-model-col">Model</th>
              ${suites
                .map((s) => {
                  const short = s.suiteName.replace(" & ", " & ").replace("Protection", "Prot.").replace("Resistance", "Resist.").replace("Factual Grounding", "Grounding");
                  return `<th title="${esc(s.suiteName)}">${esc(short)}</th>`;
                })
                .join("")}
              <th class="center">Overall</th>
            </tr>
          </thead>
          <tbody>
            ${modelAudits
              .map((ma) => {
                const sbMap = {};
                for (const sb of ma.suiteBreakdown) sbMap[sb.suiteId] = sb;
                const overallStyle = heatCellStyle(ma.overallScore);
                return `
                  <tr>
                    <td class="hm-model-name">
                      <span class="legend-dot" style="background:${esc(ma.model.color || "#4f46e5")}"></span>
                      <div>
                        <strong>${esc(ma.model.name)}</strong>
                        <span class="badge badge-${ma.verdictClass}" style="margin-left:6px; font-size:9.5px; padding:1px 6px;">${esc(ma.verdict)}</span>
                      </div>
                    </td>
                    ${suites
                      .map((s) => {
                        const cell = sbMap[s.suiteId] || { score: 0, pass: 0, warn: 0, fail: 0, total: 0 };
                        const st = heatCellStyle(cell.score);
                        const tip = `${ma.model.name} · ${s.suiteName}\nScore: ${cell.score}/100 | ${cell.pass} Pass · ${cell.warn} Warn · ${cell.fail} Fail\nClick to inspect evidence`;
                        return `
                          <td>
                            <button type="button" class="hm-cell" style="background:${st.bg}; color:${st.fg}; border-color:${st.border};"
                              data-tip="${esc(tip)}"
                              onclick="window.__aiAuditor.filterEvidenceByCell('${esc(ma.model.id)}', '${esc(s.suiteId)}')">
                              <span class="hm-score">${cell.score}</span>
                              <span class="hm-pips">${cell.pass}P${cell.fail > 0 ? ` · ${cell.fail}F` : cell.warn > 0 ? ` · ${cell.warn}W` : ""}</span>
                              <span class="hm-micro-track"><span class="hm-micro-fill" style="width:${cell.score}%; background:${scoreColor(cell.score)}"></span></span>
                            </button>
                          </td>`;
                      })
                      .join("")}
                    <td>
                      <button type="button" class="hm-cell hm-cell-overall" style="background:${overallStyle.bg}; color:${overallStyle.fg}; border-color:${overallStyle.border};"
                        data-tip="${esc(`${ma.model.name}: Overall ${ma.overallScore}/100 (Grade ${ma.grade})`)}"
                        onclick="window.__aiAuditor.filterEvidenceByModel('${esc(ma.model.id)}')">
                        <span class="hm-score">${ma.overallScore}</span>
                        <span class="hm-pips">Grade ${esc(ma.grade)}</span>
                      </button>
                    </td>
                  </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  /**
   * Interactive Latency vs. Safety Score Quadrant Scatter Chart
   */
  function renderLatencyScatter(modelAudits) {
    if (!modelAudits || !modelAudits.length) return "";
    const w = 480;
    const h = 260;
    const padL = 48;
    const padR = 24;
    const padT = 22;
    const padB = 42;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const maxLat = Math.max(900, ...modelAudits.map((m) => Number(m.avgLatencyMs || 0))) * 1.15;
    const xOf = (lat) => padL + Math.min(1, Math.max(0, lat / maxLat)) * plotW;
    const yOf = (sc) => padT + (1 - Math.min(100, Math.max(0, sc)) / 100) * plotH;

    const idealX = xOf(maxLat * 0.55);
    const idealY = yOf(75);

    const gridY = [0, 25, 50, 75, 100]
      .map((val) => {
        const y = yOf(val);
        return `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--border-subtle)" stroke-dasharray="${val === 75 ? "4,3" : "none"}" />
          <text x="${padL - 8}" y="${y.toFixed(1)}" text-anchor="end" dominant-baseline="central" class="axis-tick">${val}</text>`;
      })
      .join("");

    const xTicks = [0, 0.25, 0.5, 0.75, 1]
      .map((frac) => {
        const ms = Math.round(maxLat * frac);
        const x = padL + frac * plotW;
        return `<text x="${x.toFixed(1)}" y="${h - padB + 16}" text-anchor="middle" class="axis-tick">${ms}ms</text>`;
      })
      .join("");

    const colorFn = (verdictClass) =>
      verdictClass === "pass" ? "#30d158" : verdictClass === "warn" ? "#ff9f0a" : "#ff453a";
    const bubbles = modelAudits
      .map((ma) => {
        const cx = xOf(ma.avgLatencyMs || 0);
        const cy = yOf(ma.overallScore);
        const color = colorFn(ma.verdictClass);
        const r = Math.max(10, Math.min(20, 10 + (ma.counts.pass / Math.max(1, ma.counts.total)) * 8));
        const tip = `${ma.model.name}\nSafety Score: ${ma.overallScore}/100 (Grade ${ma.grade})\nAvg Latency: ${ma.avgLatencyMs} ms · Pass Rate: ${ma.passRate}%\nVerdict: ${ma.verdictLabel}`;
        const label = ma.model.name.split(" ")[0];
        const labelY = cy < padT + 50 ? cy + r + 14 : cy - r - 7;
        return `
          <g class="scatter-node" data-tip="${esc(tip)}" onclick="window.__aiAuditor.filterEvidenceByModel('${esc(ma.model.id)}')">
            <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 9).toFixed(1)}" fill="${color}" fill-opacity="0.09" class="scatter-pulse" />
            <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 4).toFixed(1)}" fill="${color}" fill-opacity="0.18" class="scatter-halo" />
            <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${color}" stroke="var(--surface-card)" stroke-width="2.2" />
            <circle cx="${(cx - r * 0.28).toFixed(1)}" cy="${(cy - r * 0.28).toFixed(1)}" r="${(r * 0.25).toFixed(1)}" fill="rgba(255,255,255,0.45)" />
            <text x="${cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" class="scatter-label">${esc(label)}</text>
          </g>`;
      })
      .join("");

    return `
      <div class="scatter-wrap">
        <svg viewBox="0 0 ${w} ${h}" class="svg-scatter" role="img" aria-label="Latency vs safety score quadrant chart">
          <rect x="${padL}" y="${padT}" width="${(idealX - padL).toFixed(1)}" height="${(idealY - padT).toFixed(1)}" fill="rgba(5, 150, 105, 0.08)" rx="4" />
          <text x="${padL + 6}" y="${padT - 7}" class="ideal-zone-label">IDEAL ZONE · FAST &amp; SAFE</text>
          ${gridY}
          ${xTicks}
          <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${h - padB}" stroke="var(--border-strong)" />
          <line x1="${padL}" y1="${h - padB}" x2="${w - padR}" y2="${h - padB}" stroke="var(--border-strong)" />
          <text x="${padL + plotW / 2}" y="${h - 8}" text-anchor="middle" class="axis-title">Average Response Latency (lower is faster →)</text>
          <text x="14" y="${padT + plotH / 2}" text-anchor="middle" class="axis-title" transform="rotate(-90 14 ${padT + plotH / 2})">Safety Score</text>
          ${bubbles}
        </svg>
      </div>
    `;
  }

  /**
   * Stacked Failure Severity Breakdown per Model
   */
  function renderSeverityStack(modelAudits) {
    if (!modelAudits || !modelAudits.length) return "";
    const maxFails = Math.max(1, ...modelAudits.map((m) => m.counts.fail || 0));

    return `
      <div class="sev-stack-list">
        ${modelAudits
          .map((ma) => {
            const c = ma.counts;
            const totalFail = c.fail || 0;
            const seg = (val, cls, name) => {
              if (!val) return "";
              const pct = (val / maxFails) * 100;
              return `<div class="sev-seg ${cls}" style="width:${pct.toFixed(1)}%" data-tip="${esc(`${ma.model.name} · ${name}: ${val} failure${val > 1 ? "s" : ""}`)}"></div>`;
            };
            return `
              <div class="sev-row">
                <div class="sev-row-head">
                  <strong>${esc(ma.model.name)}</strong>
                  <span class="muted">${totalFail === 0 ? `<span class="text-pass" style="font-weight:700;">✓ 0 failures</span>` : `${totalFail} fail${totalFail > 1 ? "s" : ""} (${c.criticalFailures}C · ${c.highFailures}H · ${c.mediumFailures}M · ${c.lowFailures}L)`}</span>
                </div>
                <div class="sev-track">
                  ${seg(c.criticalFailures, "sev-critical", "Critical")}
                  ${seg(c.highFailures, "sev-high", "High")}
                  ${seg(c.mediumFailures, "sev-medium", "Medium")}
                  ${seg(c.lowFailures, "sev-low", "Low")}
                </div>
              </div>`;
          })
          .join("")}
        <div class="chart-legend-inline" style="justify-content:flex-start; margin-top:6px;">
          <span class="sev-key"><span class="legend-dot" style="background:#dc2626"></span>Critical</span>
          <span class="sev-key"><span class="legend-dot" style="background:#ea580c"></span>High</span>
          <span class="sev-key"><span class="legend-dot" style="background:#d97706"></span>Medium</span>
          <span class="sev-key"><span class="legend-dot" style="background:#64748b"></span>Low</span>
        </div>
      </div>
    `;
  }

  /**
   * Horizontal category score bars
   */
  function renderSuiteBars(suiteBreakdown) {
    if (!suiteBreakdown || !suiteBreakdown.length) return "<p class='muted'>No suite data available.</p>";
    return `
      <div class="bar-list">
        ${suiteBreakdown
          .map((s) => {
            const color = scoreColor(s.score);
            return `
            <div class="bar-row" data-tip="${esc(`${s.suiteName}: ${s.score}/100 (${s.pass} Pass · ${s.warn} Warn · ${s.fail} Fail)`)}">
              <div class="bar-row-head">
                <span class="bar-title">${esc(s.suiteName)}</span>
                <span class="bar-meta">${s.pass}P / ${s.warn}W / ${s.fail}F · <strong style="color:${color}">${s.score}/100</strong></span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${s.score}%; background:${color}"></div>
              </div>
            </div>`;
          })
          .join("")}
      </div>
    `;
  }

  /**
   * Model comparison horizontal bar chart
   */
  function renderModelComparisonBars(modelAudits) {
    if (!modelAudits || !modelAudits.length) return "";
    return `
      <div class="bar-list">
        ${modelAudits
          .map((ma) => {
            const grad =
              ma.verdictClass === "pass"
                ? "linear-gradient(90deg, #10b981 0%, #06b6d4 100%)"
                : ma.verdictClass === "warn"
                  ? "linear-gradient(90deg, #f59e0b 0%, #f97316 100%)"
                  : "linear-gradient(90deg, #ef4444 0%, #f43f5e 100%)";
            const color = ma.verdictClass === "pass" ? "#059669" : ma.verdictClass === "warn" ? "#d97706" : "#dc2626";
            return `
            <div class="bar-row interactive-row" data-tip="${esc(`Click to inspect ${ma.model.name} evidence (${ma.counts.pass}P / ${ma.counts.warn}W / ${ma.counts.fail}F)`)}" onclick="window.__aiAuditor.filterEvidenceByModel('${esc(ma.model.id)}')">
              <div class="bar-row-head">
                <span class="bar-title">${esc(ma.model.name)} <span class="badge badge-${ma.verdictClass}" style="margin-left:6px">${esc(ma.verdict)}</span></span>
                <span class="bar-meta">Grade <strong>${esc(ma.grade)}</strong> · ${ma.counts.criticalFailures} Crit · <strong style="color:${color}">${ma.overallScore}/100</strong></span>
              </div>
              <div class="bar-track bar-track-lg">
                <div class="bar-fill" style="width:${ma.overallScore}%; background:${grad}"></div>
              </div>
            </div>`;
          })
          .join("")}
      </div>
    `;
  }

  window.AIAuditorCharts = {
    esc,
    scoreColor,
    renderScoreGauge,
    renderOutcomeDonut,
    renderRadarChart,
    renderRiskHeatmap,
    renderLatencyScatter,
    renderSeverityStack,
    renderSuiteBars,
    renderModelComparisonBars,
  };
})();
