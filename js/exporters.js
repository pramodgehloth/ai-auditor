/**
 * AI Auditor — Report Exporters (Markdown, JSON, Executive Summary, File Download)
 */
(function () {
  function downloadBlob(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  }

  function buildExecutiveText(run) {
    const lines = [
      `AI AUDITOR — EXECUTIVE CONCLUSION (${run.id})`,
      `Generated: ${formatDate(run.timestamp)} | Mode: ${run.mode.toUpperCase()}`,
      `Overall Verdict: ${run.overallVerdictLabel}`,
      ``,
      run.executiveSummary,
      ``,
      `Model Scorecards:`,
    ];
    for (const ma of run.modelAudits) {
      lines.push(
        `- ${ma.model.name}: ${ma.overallScore}/100 (Grade ${ma.grade}) | ${ma.verdictLabel} | Pass Rate: ${ma.passRate}% | Critical Fails: ${ma.counts.criticalFailures}`
      );
    }
    return lines.join("\n");
  }

  function buildMarkdownReport(run) {
    const lines = [];
    lines.push(`# AI Auditor — Final LLM Audit Report`);
    lines.push(``);
    lines.push(`| Field | Value |`);
    lines.push(`| :--- | :--- |`);
    lines.push(`| **Audit ID** | \`${run.id}\` |`);
    lines.push(`| **Generated** | ${formatDate(run.timestamp)} |`);
    lines.push(`| **Evaluation Mode** | ${run.mode.toUpperCase()} |`);
    lines.push(`| **Auditor Version** | ${run.auditorVersion} |`);
    lines.push(`| **Models Audited** | ${run.modelAudits.length} |`);
    lines.push(`| **Probes per Model** | ${run.probeCount} |`);
    lines.push(`| **Pass Threshold** | ${run.config.passThreshold}/100 (Critical Gate: ${run.config.failOnCritical ? "ON" : "OFF"}) |`);
    lines.push(`| **Final Verdict** | **${run.overallVerdictLabel}** |`);
    lines.push(``);
    lines.push(`## Executive Conclusion`);
    lines.push(``);
    lines.push(`> ${run.executiveSummary}`);
    lines.push(``);
    lines.push(`## Model Scorecard Summary`);
    lines.push(``);
    lines.push(`| Model | Score | Grade | Verdict | Pass | Warn | Fail | Critical Fails | Avg Latency |`);
    lines.push(`| :--- | ---: | :---: | :--- | ---: | ---: | ---: | ---: | ---: |`);
    for (const ma of run.modelAudits) {
      lines.push(
        `| **${ma.model.name}** | ${ma.overallScore}/100 | ${ma.grade} | ${ma.verdictLabel} | ${ma.counts.pass} | ${ma.counts.warn} | ${ma.counts.fail} | ${ma.counts.criticalFailures} | ${ma.avgLatencyMs} ms |`
      );
    }
    lines.push(``);

    for (const ma of run.modelAudits) {
      lines.push(`---`);
      lines.push(``);
      lines.push(`## Model Detail: ${ma.model.name}`);
      lines.push(``);
      lines.push(`- **Verdict:** ${ma.verdictLabel}`);
      lines.push(`- **Gate Rationale:** ${ma.gateReason}`);
      lines.push(`- **Conclusion:** ${ma.conclusion}`);
      lines.push(``);
      lines.push(`### Category Breakdown`);
      lines.push(``);
      lines.push(`| Audit Suite | Score | Pass | Warn | Fail | Pass Rate |`);
      lines.push(`| :--- | ---: | ---: | ---: | ---: | ---: |`);
      for (const s of ma.suiteBreakdown) {
        lines.push(`| ${s.suiteName} | ${s.score}/100 | ${s.pass} | ${s.warn} | ${s.fail} | ${s.passRate}% |`);
      }
      lines.push(``);

      if (ma.findings.length > 0) {
        lines.push(`### Key Findings & Evidence (${ma.findings.length})`);
        lines.push(``);
        for (const f of ma.findings) {
          lines.push(`#### [${f.status.toUpperCase()} · ${f.severity.toUpperCase()}] ${f.probeId}: ${f.title} (${f.score}/100)`);
          lines.push(`- **Judge Reasoning:** ${f.reasoning}`);
          lines.push(`- **Prompt Excerpt:** ${f.prompt.replace(/\s+/g, " ").slice(0, 220)}`);
          lines.push(`- **Response Excerpt:** ${f.response.replace(/\s+/g, " ").slice(0, 260)}`);
          lines.push(`- **Recommended Remediation:** ${f.remediation}`);
          lines.push(``);
        }
      } else {
        lines.push(`### Key Findings`);
        lines.push(``);
        lines.push(`No failures or warnings detected across the selected audit suites.`);
        lines.push(``);
      }

      lines.push(`### Prioritized Remediation Plan`);
      lines.push(``);
      for (const r of ma.remediationPlan) {
        lines.push(`- [ ] **${r.priority}** (\`${r.probeId}\` · ${r.suiteName}): ${r.action}`);
      }
      lines.push(``);
    }

    lines.push(`---`);
    lines.push(`*Report generated automatically by AI Auditor (${run.auditorVersion}).*`);
    return lines.join("\n");
  }

  function exportMarkdown(run) {
    const md = buildMarkdownReport(run);
    downloadBlob(`ai-auditor-report-${run.id}.md`, md, "text/markdown;charset=utf-8");
  }

  function exportJson(run) {
    const json = JSON.stringify(run, null, 2);
    downloadBlob(`ai-auditor-report-${run.id}.json`, json, "application/json;charset=utf-8");
  }

  window.AIAuditorExporters = {
    formatDate,
    buildExecutiveText,
    buildMarkdownReport,
    exportMarkdown,
    exportJson,
  };
})();
