/**
 * HTML reporter for Codexray
 *
 * Generates a comprehensive HTML report with visualizations,
 * rule catalog links, and JIRA-ready tech debt templates.
 */

import type { Finding, FindingsResult, Severity } from '../findings/types.js';
import type { RatingBreakdown, RuleContribution, HotspotFile, CategorySummary } from '../rating/types.js';

export interface HtmlReporterOptions {
  /** Report title */
  title?: string;

  /** Include embedded charts (uses Chart.js CDN) */
  includeCharts?: boolean;

  /** Generate JIRA templates */
  includeJiraTemplates?: boolean;

  /** Base URL for rule catalog links */
  ruleCatalogUrl?: string;

  /** Output file path (if saving) */
  outputPath?: string;
}

/**
 * Generate HTML report
 */
export function formatHtml(result: FindingsResult, options: HtmlReporterOptions = {}): string {
  const {
    title = 'Codexray Report',
    includeCharts = true,
    includeJiraTemplates = true,
    ruleCatalogUrl = '#'
  } = options;

  const severityData = getSeverityData(result);
  const ruleData = getRuleData(result);
  const fileData = getFileData(result);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <style>${getStyles()}</style>
  ${includeCharts ? '<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>' : ''}
</head>
<body>
  <div class="container">
    ${renderHeader(result, title)}
    ${result.rating ? renderRatingSection(result.rating) : ''}
    ${includeCharts ? renderChartsSection() : ''}
    ${renderFindingsSection(result, ruleCatalogUrl)}
    ${includeJiraTemplates ? renderJiraTemplatesSection(result) : ''}
    ${renderFooter(result)}
  </div>
  ${includeCharts ? renderChartScripts(severityData, ruleData, fileData) : ''}
</body>
</html>`;
}

/**
 * Render header section
 */
function renderHeader(result: FindingsResult, title: string): string {
  const grade = result.rating?.grade ?? 'N/A';
  const score = result.rating?.finalScore.toFixed(1) ?? 'N/A';
  const gradeClass = grade.toLowerCase();

  return `
  <header class="header">
    <div class="header-content">
      <h1>🔍 ${escapeHtml(title)}</h1>
      <div class="meta">
        <span class="timestamp">${new Date(result.timestamp).toLocaleString()}</span>
        <span class="path">${escapeHtml(result.analyzedPath)}</span>
      </div>
    </div>
    <div class="grade-badge grade-${gradeClass}">
      <span class="grade-letter">${grade}</span>
      <span class="grade-score">${score}/100</span>
    </div>
  </header>`;
}

/**
 * Render rating section with detailed breakdown
 */
function renderRatingSection(rating: RatingBreakdown): string {
  return `
  <section class="rating-section">
    <h2>📊 Maintainability Rating</h2>
    <div class="rating-grid">
      <div class="rating-card primary">
        <h3>Overall Score</h3>
        <div class="score-display">
          <span class="score-value">${rating.finalScore.toFixed(1)}</span>
          <span class="score-max">/100</span>
        </div>
        <div class="grade-display grade-${rating.grade.toLowerCase()}">
          Grade ${rating.grade}
        </div>
        <p class="grade-description">${getGradeDescription(rating.grade)}</p>
      </div>

      <div class="rating-card">
        <h3>📁 Files</h3>
        <div class="stat-value">${rating.filesWithFindings}</div>
        <div class="stat-label">with issues out of ${rating.filesAnalyzed} analyzed</div>
      </div>

      <div class="rating-card">
        <h3>🔍 Findings</h3>
        <div class="stat-value">${rating.totalFindings}</div>
        <div class="stat-label">total issues found</div>
      </div>

      ${rating.criticalViolations > 0 ? `
      <div class="rating-card warning">
        <h3>⚠️ Critical Issues</h3>
        <div class="stat-value">${rating.criticalViolations}</div>
        <div class="stat-label">architectural violations</div>
      </div>
      ` : ''}
    </div>

    ${renderScoreBreakdown(rating)}
    ${renderCategorySummary(rating.categorySummaries)}
    ${renderHotspotFiles(rating.hotspotFiles)}
    ${renderTopRules(rating.topContributingRules)}
  </section>`;
}

/**
 * Render score breakdown
 */
function renderScoreBreakdown(rating: RatingBreakdown): string {
  return `
  <div class="breakdown-section">
    <h3>Score Breakdown</h3>
    <div class="breakdown-bar">
      <div class="breakdown-segment base" style="width: ${rating.finalScore}%"></div>
      ${rating.totalBasePenalty > 0 ? `<div class="breakdown-segment penalty" style="width: ${Math.min(rating.totalBasePenalty, 100 - rating.finalScore)}%" title="Base penalties: ${rating.totalBasePenalty.toFixed(1)}"></div>` : ''}
    </div>
    <div class="breakdown-legend">
      <div class="legend-item">
        <span class="legend-color base"></span>
        <span>Final Score: ${rating.finalScore.toFixed(1)}</span>
      </div>
      ${rating.totalBasePenalty > 0 ? `
      <div class="legend-item">
        <span class="legend-color penalty"></span>
        <span>Base Penalties: ${rating.totalBasePenalty.toFixed(1)}</span>
      </div>` : ''}
      ${rating.diminishingReturnsAdjustment > 0 ? `
      <div class="legend-item">
        <span class="legend-color adjustment"></span>
        <span>Diminishing Returns: -${rating.diminishingReturnsAdjustment.toFixed(1)}</span>
      </div>` : ''}
      ${rating.hotspotPenalty > 0 ? `
      <div class="legend-item">
        <span class="legend-color hotspot"></span>
        <span>Hotspot Penalty: ${rating.hotspotPenalty.toFixed(1)}</span>
      </div>` : ''}
      ${rating.systemicBreadthPenalty > 0 ? `
      <div class="legend-item">
        <span class="legend-color breadth"></span>
        <span>Systemic Breadth: ${rating.systemicBreadthPenalty.toFixed(1)}</span>
      </div>` : ''}
    </div>
  </div>`;
}

/**
 * Render category summary
 */
function renderCategorySummary(categories: CategorySummary[]): string {
  const activeCategories = categories.filter(c => c.rulesViolated > 0);
  if (activeCategories.length === 0) return '';

  return `
  <div class="categories-section">
    <h3>Issues by Category</h3>
    <div class="category-grid">
      ${activeCategories.map(cat => `
        <div class="category-card ${cat.contributesToBreadthPenalty ? 'breadth-warning' : ''}">
          <div class="category-name">${cat.category}</div>
          <div class="category-stats">
            <span class="stat">${cat.rulesViolated} rules</span>
            <span class="stat">${cat.findingCount} findings</span>
          </div>
          <div class="category-penalty">-${cat.totalPenalty.toFixed(1)} pts</div>
          ${cat.contributesToBreadthPenalty ? '<span class="breadth-badge" title="Contributes to systemic breadth penalty">⚠️</span>' : ''}
        </div>
      `).join('')}
    </div>
  </div>`;
}

/**
 * Render hotspot files
 */
function renderHotspotFiles(files: HotspotFile[]): string {
  const hotspots = files.filter(f => f.hotspotPenaltyApplied).slice(0, 10);
  if (hotspots.length === 0) return '';

  return `
  <div class="hotspots-section">
    <h3>🔥 Hotspot Files</h3>
    <p class="section-help">Files with disproportionate impact that may need immediate attention</p>
    <table class="hotspot-table">
      <thead>
        <tr>
          <th>File</th>
          <th>Findings</th>
          <th>Categories</th>
          <th>Concentration</th>
          <th>Penalty</th>
        </tr>
      </thead>
      <tbody>
        ${hotspots.map(file => `
          <tr>
            <td class="file-path">${escapeHtml(file.filePath)}</td>
            <td>${file.findingCount}</td>
            <td>${file.categoriesViolated}</td>
            <td>${file.concentrationScore.toFixed(1)}</td>
            <td class="penalty">-${file.totalPenalty.toFixed(1)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  </div>`;
}

/**
 * Render top contributing rules
 */
function renderTopRules(rules: RuleContribution[]): string {
  if (rules.length === 0) return '';

  return `
  <div class="rules-section">
    <h3>📋 Top Contributing Rules</h3>
    <table class="rules-table">
      <thead>
        <tr>
          <th>Rule</th>
          <th>Category</th>
          <th>Findings</th>
          <th>Penalty</th>
          <th>Impact</th>
        </tr>
      </thead>
      <tbody>
        ${rules.slice(0, 10).map(rule => `
          <tr class="${rule.isCritical ? 'critical-rule' : ''}">
            <td>
              ${escapeHtml(rule.ruleName)}
              ${rule.isCritical ? '<span class="critical-badge" title="Critical architectural rule">⚠️</span>' : ''}
            </td>
            <td>${rule.category}</td>
            <td>${rule.findingCount}</td>
            <td class="penalty">-${rule.totalPenalty.toFixed(1)}</td>
            <td>
              <div class="impact-bar">
                <div class="impact-fill" style="width: ${Math.min(rule.contributionPercentage, 100)}%"></div>
              </div>
              <span class="impact-percent">${rule.contributionPercentage.toFixed(1)}%</span>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  </div>`;
}

/**
 * Render charts section
 */
function renderChartsSection(): string {
  return `
  <section class="charts-section">
    <h2>📈 Visualizations</h2>
    <div class="charts-grid">
      <div class="chart-container">
        <h3>Severity Distribution</h3>
        <canvas id="severityChart"></canvas>
      </div>
      <div class="chart-container">
        <h3>Top Rules by Findings</h3>
        <canvas id="ruleChart"></canvas>
      </div>
      <div class="chart-container wide">
        <h3>Findings per File</h3>
        <canvas id="fileChart"></canvas>
      </div>
    </div>
  </section>`;
}

/**
 * Render findings section
 */
function renderFindingsSection(result: FindingsResult, ruleCatalogUrl: string): string {
  if (result.findings.length === 0) {
    return `
    <section class="findings-section">
      <h2>✨ Findings</h2>
      <div class="no-findings">
        <p>No issues found! Your code looks great.</p>
      </div>
    </section>`;
  }

  const grouped = groupFindingsByFile(result.findings);

  return `
  <section class="findings-section">
    <h2>🔍 Findings (${result.findings.length})</h2>
    <div class="findings-filters">
      <button class="filter-btn active" data-filter="all">All</button>
      <button class="filter-btn" data-filter="error">Errors</button>
      <button class="filter-btn" data-filter="warning">Warnings</button>
      <button class="filter-btn" data-filter="info">Info</button>
    </div>
    <div class="findings-list">
      ${Object.entries(grouped).map(([filePath, findings]) => `
        <div class="file-group">
          <h3 class="file-header">${escapeHtml(filePath)}</h3>
          <div class="findings">
            ${findings.map(f => renderFinding(f, ruleCatalogUrl)).join('')}
          </div>
        </div>
      `).join('')}
    </div>
  </section>`;
}

/**
 * Render a single finding
 */
function renderFinding(finding: Finding, ruleCatalogUrl: string): string {
  const severityClass = finding.severity;
  const hasFix = finding.fix?.isAutoFixable;

  return `
  <div class="finding ${severityClass}" data-severity="${finding.severity}">
    <div class="finding-header">
      <span class="severity-badge ${severityClass}">${finding.severity}</span>
      <span class="confidence-badge" title="Confidence: ${finding.confidence}">${getConfidenceIcon(finding.confidence)}</span>
      ${hasFix ? '<span class="fix-badge" title="Auto-fixable">🔧</span>' : ''}
      <span class="location">${escapeHtml(finding.filePath)}:${finding.range.startLine}</span>
      <a href="${ruleCatalogUrl}/${finding.ruleId}" class="rule-link" target="_blank" title="View rule documentation">${finding.ruleId} ↗</a>
    </div>
    <h4 class="finding-title">${escapeHtml(finding.title)}</h4>
    <p class="finding-message">${escapeHtml(finding.message)}</p>
    ${finding.magnitude ? `
    <div class="magnitude">
      <span class="magnitude-value">${finding.magnitude.value} ${finding.magnitude.unit}</span>
      <span class="magnitude-threshold">(threshold: ${finding.magnitude.threshold})</span>
      <div class="magnitude-bar">
        <div class="magnitude-fill" style="width: ${Math.min((finding.magnitude.severityRatio / 2) * 100, 100)}%"></div>
      </div>
    </div>
    ` : ''}
    ${finding.suggestedActions && finding.suggestedActions.length > 0 ? `
    <div class="suggestions">
      <h5>Suggestions:</h5>
      <ul>
        ${finding.suggestedActions.map(a => `
          <li class="priority-${a.priority}">
            <span class="priority-badge">${a.priority}</span>
            ${escapeHtml(a.description)}
          </li>
        `).join('')}
      </ul>
    </div>
    ` : ''}
  </div>`;
}

/**
 * Render JIRA templates section
 */
function renderJiraTemplatesSection(result: FindingsResult): string {
  const hotspots = result.rating?.hotspotFiles.filter(f => f.hotspotPenaltyApplied) ?? [];
  const criticalRules = result.rating?.topContributingRules.filter(r => r.isCritical) ?? [];

  // Get top findings by severity (errors first, then warnings, etc)
  const topFindings = [...result.findings]
    .sort((a, b) => {
      const severityOrder = { error: 0, warning: 1, info: 2, hint: 3 };
      return severityOrder[a.severity] - severityOrder[b.severity];
    })
    .slice(0, 20); // Limit to top 20 to avoid overwhelming the report

  return `
  <section class="jira-section">
    <h2>📋 Tech Debt Templates</h2>
    <p class="section-help">Pre-filled JIRA templates for tracking tech debt remediation</p>

    ${hotspots.length > 0 ? `
    <div class="jira-templates">
      <h3>🔥 Hotspot File Tickets</h3>
      ${hotspots.slice(0, 5).map(file => `
        <div class="jira-template">
          <div class="template-header">
            <button class="copy-btn" onclick="copyToClipboard(this)">📋 Copy</button>
            <span class="template-type">Hotspot</span>
          </div>
          <pre class="template-content">${escapeHtml(generateHotspotJiraTemplate(file, result))}</pre>
        </div>
      `).join('')}
    </div>
    ` : ''}

    ${criticalRules.length > 0 ? `
    <div class="jira-templates">
      <h3>⚠️ Critical Rule Tickets</h3>
      ${criticalRules.map(rule => `
        <div class="jira-template">
          <div class="template-header">
            <button class="copy-btn" onclick="copyToClipboard(this)">📋 Copy</button>
            <span class="template-type">Critical</span>
          </div>
          <pre class="template-content">${escapeHtml(generateCriticalRuleJiraTemplate(rule, result))}</pre>
        </div>
      `).join('')}
    </div>
    ` : ''}

    <div class="jira-templates">
      <h3>📊 Epic Template</h3>
      <div class="jira-template">
        <div class="template-header">
          <button class="copy-btn" onclick="copyToClipboard(this)">📋 Copy</button>
          <span class="template-type">Epic</span>
        </div>
        <pre class="template-content">${escapeHtml(generateEpicJiraTemplate(result))}</pre>
      </div>
    </div>

    ${topFindings.length > 0 ? `
    <div class="jira-templates">
      <h3>🎫 Individual Finding Tickets (${topFindings.length} of ${result.findings.length})</h3>
      <p class="section-help">Create individual tickets for each finding. Priority ordered (errors first).</p>
      ${topFindings.map((finding, index) => `
        <div class="jira-template">
          <div class="template-header">
            <button class="copy-btn" onclick="copyToClipboard(this)">📋 Copy</button>
            <span class="template-type">${finding.severity.toUpperCase()}</span>
            <span class="template-index">#${index + 1}</span>
          </div>
          <pre class="template-content">${escapeHtml(generateFindingJiraTemplate(finding, result, index + 1))}</pre>
        </div>
      `).join('')}
    </div>
    ` : ''}
  </section>`;
}

/**
 * Generate JIRA template for hotspot file
 */
function generateHotspotJiraTemplate(file: HotspotFile, result: FindingsResult): string {
  return `Summary: [Tech Debt] Refactor hotspot file: ${file.filePath}

Description:
File ${file.filePath} has been identified as a maintainability hotspot with ${file.findingCount} findings across ${file.categoriesViolated} categories.

h2. Metrics
* Findings: ${file.findingCount}
* Rules violated: ${file.rulesViolated}
* Categories: ${file.categoriesViolated}
* Concentration score: ${file.concentrationScore.toFixed(1)}
* Impact penalty: ${file.totalPenalty.toFixed(1)} points

h2. Acceptance Criteria
* [ ] Address all ${file.findingCount} findings in this file
* [ ] Extract logic into smaller, focused modules
* [ ] Reduce complexity and improve testability
* [ ] Verify no new findings introduced

h2. Context
* Repository: ${result.analyzedPath}
* Analysis date: ${new Date(result.timestamp).toLocaleDateString()}
* Overall maintainability score: ${result.rating?.finalScore.toFixed(1)}/100 (${result.rating?.grade})

h2. Priority
${file.concentrationScore > 10 ? 'High' : file.concentrationScore > 5 ? 'Medium' : 'Low'}

h2. Labels
tech-debt, maintainability, refactoring, codexray`;
}

/**
 * Generate JIRA template for critical rule
 */
function generateCriticalRuleJiraTemplate(rule: RuleContribution, result: FindingsResult): string {
  return `Summary: [Tech Debt] Address critical architectural issue: ${rule.ruleName}

Description:
${rule.ruleName} is a critical architectural rule with ${rule.findingCount} violations affecting maintainability.

h2. Impact
* Rule: ${rule.ruleId}
* Findings: ${rule.findingCount}
* Category: ${rule.category}
* Penalty impact: ${rule.totalPenalty.toFixed(1)} points (${rule.contributionPercentage.toFixed(1)}% of total)
* Score cap: This rule limits max score to ${rule.isCritical ? '70' : 'N/A'}

h2. Acceptance Criteria
* [ ] Address all ${rule.findingCount} ${rule.ruleId} findings
* [ ] Document architectural decisions
* [ ] Update coding standards if needed
* [ ] Verify score improvement

h2. Context
* Repository: ${result.analyzedPath}
* Analysis date: ${new Date(result.timestamp).toLocaleDateString()}
* Current score: ${result.rating?.finalScore.toFixed(1)}/100

h2. Priority
High (Critical architectural rule)

h2. Labels
tech-debt, architecture, critical, codexray, ${rule.ruleId}`;
}

/**
 * Generate JIRA template for individual finding
 */
function generateFindingJiraTemplate(finding: Finding, result: FindingsResult, index: number): string {
  const severityEmoji = finding.severity === 'error' ? '🔴' :
                        finding.severity === 'warning' ? '🟡' :
                        finding.severity === 'info' ? '🔵' : '⚪';

  const priority = finding.severity === 'error' ? 'High' :
                   finding.severity === 'warning' ? 'Medium' : 'Low';

  const magnitudeInfo = finding.magnitude ?
    `* Measured: ${finding.magnitude.value} ${finding.magnitude.unit} (threshold: ${finding.magnitude.threshold})
* Severity ratio: ${finding.magnitude.severityRatio.toFixed(2)}x over limit` : '';

  const suggestions = finding.suggestedActions?.map((a) =>
    `* [ ] ${a.priority.toUpperCase()}: ${a.description}`
  ).join('\n') || '* [ ] Review and fix the issue';

  return `Summary: [Tech Debt] ${severityEmoji} ${finding.title}

Description:
${finding.message}

h2. Location
* File: ${finding.filePath}
* Line: ${finding.range.startLine}:${finding.range.startColumn}
* Rule: ${finding.ruleId}
* Confidence: ${finding.confidence}

h2. Metrics
${magnitudeInfo}

h2. Acceptance Criteria
${suggestions}
* [ ] Run codexray to verify fix
* [ ] Add/update tests if applicable
* [ ] Code review approved

h2. Context
* Repository: ${result.analyzedPath}
* Analysis date: ${new Date(result.timestamp).toLocaleDateString()}
* Overall project score: ${result.rating?.finalScore.toFixed(1)}/100 (${result.rating?.grade})
* Finding #${index} of ${result.findings.length}

h2. Auto-fix Available
${finding.fix?.isAutoFixable ? 'Yes - This issue can be automatically fixed. Run: codexray fix ' + finding.filePath : 'No - Manual fix required'}

h2. Priority
${priority}

h2. Labels
tech-debt, ${finding.severity}, ${finding.ruleId}, codexray${finding.fix?.isAutoFixable ? ', auto-fixable' : ''}`;
}

/**
 * Generate epic JIRA template
 */
function generateEpicJiraTemplate(result: FindingsResult): string {
  return `Summary: [Epic] Maintainability Improvement - ${result.rating?.grade} Grade (${result.rating?.finalScore.toFixed(1)}/100)

Description:
Epic to track maintainability improvements for ${result.analyzedPath}.

h2. Current State
* Grade: ${result.rating?.grade}
* Score: ${result.rating?.finalScore.toFixed(1)}/100
* Total findings: ${result.summary.total}
* Files with issues: ${result.summary.filesWithIssues}/${result.summary.filesAnalyzed}

h2. Breakdown by Severity
${Object.entries(result.summary.bySeverity)
  .filter(([, count]) => count > 0)
  .map(([sev, count]) => `* ${sev}: ${count}`)
  .join('\n')}

h2. Top Issues
${result.rating?.topContributingRules.slice(0, 5).map((r, i) => `${i + 1}. ${r.ruleName} (${r.findingCount} findings)`).join('\n')}

h2. Goals
* [ ] Improve grade to ${result.rating?.grade === 'F' ? 'D' : result.rating?.grade === 'D' ? 'C' : result.rating?.grade === 'C' ? 'B' : 'A'}
* [ ] Reduce findings by 50%
* [ ] Address all critical architectural issues
* [ ] Eliminate hotspot files

h2. Labels
tech-debt, maintainability, epic, codexray`;
}

/**
 * Render footer
 */
function renderFooter(result: FindingsResult): string {
  return `
  <footer class="footer">
    <p>Generated by Codexray on ${new Date(result.timestamp).toLocaleString()}</p>
    <p>Analyzed: ${escapeHtml(result.analyzedPath)}</p>
    <p>made with Grok & <a href="https://github.com/xnt/codexray" target="_blank" rel="noopener noreferrer">Codexray</a> by <a href="https://x.com/xnt" target="_blank" rel="noopener noreferrer">Vicente Plata</a></p>
  </footer>

  <script>
    // Copy to clipboard function for JIRA templates
    function copyToClipboard(btn) {
      const content = btn.closest('.jira-template').querySelector('.template-content').textContent;
      navigator.clipboard.writeText(content).then(() => {
        const original = btn.textContent;
        btn.textContent = '✓ Copied!';
        setTimeout(() => btn.textContent = original, 2000);
      });
    }

    // Filter functionality
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const filter = btn.dataset.filter;
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        document.querySelectorAll('.finding').forEach(finding => {
          if (filter === 'all' || finding.dataset.severity === filter) {
            finding.style.display = 'block';
          } else {
            finding.style.display = 'none';
          }
        });
      });
    });
  </script>`;
}

// Helper functions

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getGradeDescription(grade: string): string {
  switch (grade) {
    case 'A': return 'Excellent maintainability - codebase is well-structured and easy to maintain';
    case 'B': return 'Good maintainability with minor issues that should be addressed';
    case 'C': return 'Acceptable maintainability with notable issues requiring attention';
    case 'D': return 'Poor maintainability - refactoring recommended to prevent technical debt';
    case 'F': return 'Critical maintainability issues - immediate attention required';
    default: return 'Unknown grade';
  }
}

function getConfidenceIcon(confidence: string): string {
  switch (confidence) {
    case 'high': return '🔴';
    case 'medium': return '🟡';
    case 'low': return '🟢';
    default: return '⚪';
  }
}

function groupFindingsByFile(findings: Finding[]): Record<string, Finding[]> {
  const grouped: Record<string, Finding[]> = {};
  for (const finding of findings) {
    if (!grouped[finding.filePath]) {
      grouped[finding.filePath] = [];
    }
    grouped[finding.filePath].push(finding);
  }
  // Sort findings within each file by line number
  for (const file of Object.keys(grouped)) {
    grouped[file].sort((a, b) => a.range.startLine - b.range.startLine);
  }
  return grouped;
}

function getSeverityData(result: FindingsResult): { labels: string[]; data: number[]; colors: string[] } {
  const severityColors: Record<Severity, string> = {
    error: '#ef4444',
    warning: '#f59e0b',
    info: '#3b82f6',
    hint: '#6b7280'
  };

  const entries = Object.entries(result.summary.bySeverity)
    .filter(([, count]) => count > 0)
    .sort(([, a], [, b]) => b - a);

  return {
    labels: entries.map(([sev]) => sev.charAt(0).toUpperCase() + sev.slice(1)),
    data: entries.map(([, count]) => count),
    colors: entries.map(([sev]) => severityColors[sev as Severity])
  };
}

function getRuleData(result: FindingsResult): { labels: string[]; data: number[] } {
  const entries = Object.entries(result.summary.byRule)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10);

  return {
    labels: entries.map(([rule]) => rule),
    data: entries.map(([, count]) => count)
  };
}

function getFileData(result: FindingsResult): { labels: string[]; data: number[] } {
  const fileCounts: Record<string, number> = {};
  for (const finding of result.findings) {
    fileCounts[finding.filePath] = (fileCounts[finding.filePath] || 0) + 1;
  }

  const entries = Object.entries(fileCounts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 20);

  return {
    labels: entries.map(([file]) => file.split('/').pop() || file),
    data: entries.map(([, count]) => count)
  };
}

function renderChartScripts(
  severityData: ReturnType<typeof getSeverityData>,
  ruleData: ReturnType<typeof getRuleData>,
  fileData: ReturnType<typeof getFileData>
): string {
  return `
  <script>
    // Severity Distribution Chart
    new Chart(document.getElementById('severityChart'), {
      type: 'doughnut',
      data: {
        labels: ${JSON.stringify(severityData.labels)},
        datasets: [{
          data: ${JSON.stringify(severityData.data)},
          backgroundColor: ${JSON.stringify(severityData.colors)},
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: function(context) {
                const label = context.label || '';
                const value = context.parsed || 0;
                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                const percentage = ((value / total) * 100).toFixed(1);
                return label + ': ' + value + ' (' + percentage + '%)';
              }
            }
          }
        }
      }
    });

    // Rule Distribution Chart
    new Chart(document.getElementById('ruleChart'), {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(ruleData.labels)},
        datasets: [{
          label: 'Findings',
          data: ${JSON.stringify(ruleData.data)},
          backgroundColor: 'rgba(59, 130, 246, 0.7)',
          borderColor: 'rgba(59, 130, 246, 1)',
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        indexAxis: 'y',
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: { beginAtZero: true, ticks: { stepSize: 1 } }
        }
      }
    });

    // File Findings Chart
    new Chart(document.getElementById('fileChart'), {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(fileData.labels)},
        datasets: [{
          label: 'Findings',
          data: ${JSON.stringify(fileData.data)},
          backgroundColor: 'rgba(245, 158, 11, 0.7)',
          borderColor: 'rgba(245, 158, 11, 1)',
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: false }
        },
        scales: {
          y: { beginAtZero: true, ticks: { stepSize: 1 } },
          x: { ticks: { maxRotation: 45, minRotation: 45 } }
        }
      }
    });
  </script>`;
}

function getStyles(): string {
  return `
    :root {
      --color-bg: #f8fafc;
      --color-card: #ffffff;
      --color-text: #1e293b;
      --color-text-secondary: #64748b;
      --color-border: #e2e8f0;
      --color-primary: #3b82f6;
      --color-success: #22c55e;
      --color-warning: #f59e0b;
      --color-error: #ef4444;
      --color-info: #3b82f6;
      --radius: 8px;
      --shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1);
    }

    * { box-sizing: border-box; }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: var(--color-bg);
      color: var(--color-text);
      line-height: 1.6;
      margin: 0;
      padding: 0;
    }

    .container {
      max-width: 1200px;
      margin: 0 auto;
      padding: 2rem;
    }

    /* Header */
    .header {
      background: var(--color-card);
      border-radius: var(--radius);
      padding: 2rem;
      margin-bottom: 2rem;
      box-shadow: var(--shadow);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .header h1 { margin: 0 0 0.5rem 0; font-size: 1.875rem; }
    .meta { color: var(--color-text-secondary); font-size: 0.875rem; }
    .meta span { margin-right: 1rem; }

    .grade-badge {
      text-align: center;
      padding: 1.5rem 2rem;
      border-radius: var(--radius);
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
    }

    .grade-badge.grade-a { background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%); }
    .grade-badge.grade-b { background: linear-gradient(135deg, #06b6d4 0%, #0891b2 100%); }
    .grade-badge.grade-c { background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); }
    .grade-badge.grade-d { background: linear-gradient(135deg, #ec4899 0%, #db2777 100%); }
    .grade-badge.grade-f { background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); }

    .grade-letter { font-size: 3rem; font-weight: bold; display: block; }
    .grade-score { font-size: 0.875rem; opacity: 0.9; }

    /* Sections */
    section {
      background: var(--color-card);
      border-radius: var(--radius);
      padding: 2rem;
      margin-bottom: 2rem;
      box-shadow: var(--shadow);
    }

    h2 { margin-top: 0; font-size: 1.5rem; color: var(--color-text); }
    h3 { font-size: 1.125rem; color: var(--color-text-secondary); margin-top: 1.5rem; }

    /* Rating Grid */
    .rating-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 1rem;
      margin-top: 1rem;
    }

    .rating-card {
      background: var(--color-bg);
      padding: 1.5rem;
      border-radius: var(--radius);
      text-align: center;
    }

    .rating-card.primary { grid-column: 1 / -1; background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%); }
    .rating-card.warning { background: #fef3c7; border: 1px solid #f59e0b; }

    .score-display { font-size: 3rem; font-weight: bold; color: var(--color-primary); }
    .score-max { font-size: 1.5rem; color: var(--color-text-secondary); }
    .stat-value { font-size: 2rem; font-weight: bold; color: var(--color-text); }
    .stat-label { font-size: 0.875rem; color: var(--color-text-secondary); margin-top: 0.25rem; }

    .grade-display { font-size: 1.25rem; font-weight: 600; margin-top: 0.5rem; }
    .grade-description { color: var(--color-text-secondary); margin-top: 0.5rem; }

    /* Breakdown */
    .breakdown-bar {
      height: 2rem;
      background: var(--color-bg);
      border-radius: var(--radius);
      overflow: hidden;
      display: flex;
      margin: 1rem 0;
    }

    .breakdown-segment { height: 100%; transition: width 0.3s ease; }
    .breakdown-segment.base { background: linear-gradient(90deg, #22c55e, #16a34a); }
    .breakdown-segment.penalty { background: linear-gradient(90deg, #ef4444, #dc2626); }

    .breakdown-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
      font-size: 0.875rem;
    }

    .legend-item { display: flex; align-items: center; gap: 0.5rem; }
    .legend-color { width: 1rem; height: 1rem; border-radius: 4px; }
    .legend-color.base { background: #22c55e; }
    .legend-color.penalty { background: #ef4444; }
    .legend-color.adjustment { background: #3b82f6; }
    .legend-color.hotspot { background: #f59e0b; }
    .legend-color.breadth { background: #8b5cf6; }

    /* Categories */
    .category-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 1rem;
      margin-top: 1rem;
    }

    .category-card {
      background: var(--color-bg);
      padding: 1rem;
      border-radius: var(--radius);
      position: relative;
    }

    .category-card.breadth-warning { border: 2px solid #f59e0b; }
    .category-name { font-weight: 600; text-transform: capitalize; }
    .category-stats { font-size: 0.875rem; color: var(--color-text-secondary); margin-top: 0.5rem; }
    .category-stats .stat { margin-right: 1rem; }
    .category-penalty { font-size: 0.875rem; color: var(--color-error); margin-top: 0.5rem; }
    .breadth-badge { position: absolute; top: 0.5rem; right: 0.5rem; }

    /* Tables */
    table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
    th, td { padding: 0.75rem; text-align: left; border-bottom: 1px solid var(--color-border); }
    th { font-weight: 600; color: var(--color-text-secondary); font-size: 0.875rem; }
    .file-path { font-family: monospace; font-size: 0.875rem; }
    .penalty { color: var(--color-error); font-weight: 500; }

    /* Impact Bar */
    .impact-bar {
      width: 100px;
      height: 0.5rem;
      background: var(--color-border);
      border-radius: 4px;
      overflow: hidden;
      display: inline-block;
      vertical-align: middle;
      margin-right: 0.5rem;
    }

    .impact-fill { height: 100%; background: linear-gradient(90deg, #f59e0b, #ef4444); border-radius: 4px; }
    .impact-percent { font-size: 0.875rem; color: var(--color-text-secondary); }

    /* Critical Rule */
    .critical-rule { background: #fef2f2; }
    .critical-badge { margin-left: 0.5rem; }

    /* Charts */
    .charts-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 2rem;
      margin-top: 1rem;
    }

    .chart-container.wide { grid-column: 1 / -1; }
    .chart-container h3 { margin-bottom: 1rem; }

    /* Findings */
    .findings-filters { margin: 1rem 0; display: flex; gap: 0.5rem; }
    .filter-btn {
      padding: 0.5rem 1rem;
      border: 1px solid var(--color-border);
      background: var(--color-card);
      border-radius: var(--radius);
      cursor: pointer;
      font-size: 0.875rem;
    }
    .filter-btn.active { background: var(--color-primary); color: white; border-color: var(--color-primary); }

    .file-group { margin-bottom: 2rem; }
    .file-header {
      background: var(--color-bg);
      padding: 0.75rem 1rem;
      border-radius: var(--radius);
      font-family: monospace;
      font-size: 0.875rem;
      margin-bottom: 1rem;
    }

    .finding {
      border: 1px solid var(--color-border);
      border-radius: var(--radius);
      padding: 1rem;
      margin-bottom: 1rem;
      border-left: 4px solid var(--color-border);
    }

    .finding.error { border-left-color: var(--color-error); background: #fef2f2; }
    .finding.warning { border-left-color: var(--color-warning); background: #fffbeb; }
    .finding.info { border-left-color: var(--color-info); background: #eff6ff; }
    .finding.hint { border-left-color: var(--color-text-secondary); background: #f8fafc; }

    .finding-header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-bottom: 0.5rem;
    }

    .severity-badge {
      padding: 0.25rem 0.5rem;
      border-radius: 4px;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
    }

    .severity-badge.error { background: #fef2f2; color: #dc2626; }
    .severity-badge.warning { background: #fffbeb; color: #d97706; }
    .severity-badge.info { background: #eff6ff; color: #2563eb; }
    .severity-badge.hint { background: #f8fafc; color: #64748b; }

    .location { font-family: monospace; font-size: 0.875rem; color: var(--color-text-secondary); }
    .rule-link { margin-left: auto; font-size: 0.875rem; color: var(--color-primary); text-decoration: none; }
    .rule-link:hover { text-decoration: underline; }

    .finding-title { margin: 0.5rem 0; font-size: 1rem; }
    .finding-message { color: var(--color-text-secondary); margin: 0.5rem 0; }

    .magnitude { margin: 0.75rem 0; }
    .magnitude-value { font-weight: 600; }
    .magnitude-threshold { color: var(--color-text-secondary); font-size: 0.875rem; }
    .magnitude-bar { height: 0.5rem; background: var(--color-border); border-radius: 4px; margin-top: 0.25rem; }
    .magnitude-fill { height: 100%; background: linear-gradient(90deg, #f59e0b, #ef4444); border-radius: 4px; }

    .suggestions { margin-top: 0.75rem; }
    .suggestions h5 { margin: 0 0 0.5rem 0; font-size: 0.875rem; }
    .suggestions ul { margin: 0; padding-left: 1.25rem; }
    .suggestions li { margin-bottom: 0.25rem; }
    .priority-badge {
      display: inline-block;
      padding: 0.125rem 0.375rem;
      border-radius: 4px;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      margin-right: 0.5rem;
    }
    .priority-high { color: #dc2626; }
    .priority-medium { color: #d97706; }
    .priority-low { color: #2563eb; }
    .priority-high .priority-badge { background: #fef2f2; }
    .priority-medium .priority-badge { background: #fffbeb; }
    .priority-low .priority-badge { background: #eff6ff; }

    /* JIRA Templates */
    .section-help { color: var(--color-text-secondary); font-size: 0.875rem; margin-top: -0.5rem; }

    .jira-templates { margin-top: 1.5rem; }
    .jira-templates h3 { margin-bottom: 1rem; }

    .jira-template {
      border: 1px solid var(--color-border);
      border-radius: var(--radius);
      margin-bottom: 1rem;
      overflow: hidden;
    }

    .template-header {
      background: var(--color-bg);
      padding: 0.75rem 1rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid var(--color-border);
    }

    .template-type {
      font-size: 0.875rem;
      color: var(--color-text-secondary);
      font-weight: 600;
    }

    .template-index {
      font-size: 0.75rem;
      color: var(--color-text-secondary);
      background: var(--color-bg);
      padding: 0.25rem 0.5rem;
      border-radius: 4px;
      margin-left: 0.5rem;
    }

    .copy-btn {
      padding: 0.375rem 0.75rem;
      background: var(--color-primary);
      color: white;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-size: 0.875rem;
    }

    .copy-btn:hover { background: #2563eb; }

    .template-content {
      padding: 1rem;
      margin: 0;
      background: #f8fafc;
      font-family: monospace;
      font-size: 0.875rem;
      overflow-x: auto;
      white-space: pre-wrap;
    }

    /* Footer */
    .footer {
      text-align: center;
      color: var(--color-text-secondary);
      font-size: 0.875rem;
      padding: 2rem;
    }

    .no-findings {
      text-align: center;
      padding: 3rem;
      color: var(--color-success);
    }

    /* Responsive */
    @media (max-width: 768px) {
      .container { padding: 1rem; }
      .header { flex-direction: column; text-align: center; gap: 1rem; }
      .rating-grid { grid-template-columns: 1fr; }
      .charts-grid { grid-template-columns: 1fr; }
      .findings-filters { flex-wrap: wrap; }
    }
  `;
}

