/**
 * Terminal reporter for Codexray
 * 
 * Outputs findings in a human-readable format for the terminal.
 */

import type { Finding, FindingsResult, Severity } from '../findings/types.js';
import type { RatingBreakdown, MaintainabilityGrade } from '../rating/types.js';

// Use chalk for colors (ESM/CommonJS compatibility)
const chalk = require('chalk');

const SEVERITY_COLORS: Record<Severity, typeof chalk> = {
  error: chalk.red,
  warning: chalk.yellow,
  info: chalk.blue,
  hint: chalk.gray
};

const SEVERITY_ICONS: Record<Severity, string> = {
  error: '✖',
  warning: '⚠',
  info: 'ℹ',
  hint: '💡'
};

const GRADE_COLORS: Record<MaintainabilityGrade, typeof chalk> = {
  A: chalk.green,
  B: chalk.cyan,
  C: chalk.yellow,
  D: chalk.magenta,
  F: chalk.red
};

export interface TerminalReporterOptions {
  /** Show code snippets */
  showCode?: boolean;
  
  /** Max findings to show */
  maxFindings?: number;
  
  /** Show suggestions */
  showSuggestions?: boolean;
  
  /** Verbose output */
  verbose?: boolean;
  
  /** Show detailed rating breakdown */
  showRatingDetails?: boolean;
}

/**
 * Format findings for terminal output
 */
export function formatTerminal(
  result: FindingsResult,
  options: TerminalReporterOptions = {}
): string {
  const {
    showCode = true,
    maxFindings,
    showSuggestions = true,
    verbose = false,
    showRatingDetails = false
  } = options;
  
  const lines: string[] = [];
  
  // Header
  lines.push('');
  lines.push(chalk.bold.cyan('╔═══════════════════════════════════════════════════════════════╗'));
  lines.push(chalk.bold.cyan('║') + chalk.bold.white('                      Codexray Report                         ') + chalk.bold.cyan('║'));
  lines.push(chalk.bold.cyan('╚═══════════════════════════════════════════════════════════════╝'));
  lines.push('');
  
  // Summary
  lines.push(formatSummary(result));
  lines.push('');
  
  // Rating details if requested
  if (showRatingDetails && result.rating) {
    lines.push(formatRatingDetails(result.rating));
    lines.push('');
  }
  
  // Findings
  if (result.findings.length === 0) {
    lines.push(chalk.green('✨ No issues found! Your code looks great.'));
    lines.push('');
  } else {
    lines.push(chalk.bold('Findings:'));
    lines.push(chalk.gray('─'.repeat(60)));
    
    const findingsToShow = maxFindings
      ? result.findings.slice(0, maxFindings)
      : result.findings;
    
    // Group by file
    const byFile = groupByFile(findingsToShow);
    
    for (const [filePath, findings] of Object.entries(byFile)) {
      lines.push('');
      lines.push(chalk.underline.white(filePath));
      
      for (const finding of findings) {
        lines.push(formatFinding(finding, { showCode, showSuggestions, verbose }));
      }
    }
    
    if (maxFindings && result.findings.length > maxFindings) {
      lines.push('');
      lines.push(chalk.gray(`... and ${result.findings.length - maxFindings} more findings`));
    }
  }
  
  // Footer
  lines.push('');
  lines.push(chalk.gray('─'.repeat(60)));
  lines.push(chalk.gray(`Analyzed: ${result.analyzedPath}`));
  lines.push(chalk.gray(`Timestamp: ${result.timestamp}`));
  lines.push(chalk.gray('made with Grok & Codexray [https://github.com/xnt/codexray] by Vicente Plata [https://x.com/xnt]'));
  lines.push('');
  
  return lines.join('\n');
}

/**
 * Format detailed rating breakdown
 */
function formatRatingDetails(rating: RatingBreakdown): string {
  const lines: string[] = [];
  
  lines.push(chalk.bold('Rating Details:'));
  lines.push(chalk.gray('─'.repeat(60)));
  
  // Top contributing rules
  if (rating.topContributingRules.length > 0) {
    lines.push('');
    lines.push(chalk.bold('Top Contributing Rules:'));
    for (const rule of rating.topContributingRules.slice(0, 5)) {
      const critical = rule.isCritical ? chalk.red(' [CRITICAL]') : '';
      lines.push(`  ${chalk.yellow(rule.ruleId)}${critical}`);
      lines.push(`    Penalty: ${rule.totalPenalty.toFixed(1)} (${rule.contributionPercentage.toFixed(1)}%)`);
      lines.push(`    Findings: ${rule.findingCount}`);
      if (rule.diminishingReturnsApplied) {
        lines.push(chalk.gray('    (diminishing returns applied)'));
      }
    }
  }
  
  // Hotspot files
  if (rating.hotspotFiles.length > 0) {
    const hotspots = rating.hotspotFiles.filter(f => f.hotspotPenaltyApplied);
    if (hotspots.length > 0) {
      lines.push('');
      lines.push(chalk.bold('Hotspot Files:'));
      for (const file of hotspots.slice(0, 5)) {
        lines.push(`  ${chalk.yellow(file.filePath)}`);
        lines.push(`    Findings: ${file.findingCount}`);
        lines.push(`    Categories: ${file.categoriesViolated}`);
        lines.push(`    Concentration: ${file.concentrationScore.toFixed(1)}`);
      }
    }
  }
  
  // Category summaries
  if (rating.categorySummaries.length > 0) {
    lines.push('');
    lines.push(chalk.bold('By Category:'));
    for (const cat of rating.categorySummaries) {
      if (cat.rulesViolated > 0) {
        const breadthIndicator = cat.contributesToBreadthPenalty ? chalk.yellow(' ⚠') : '';
        lines.push(`  ${cat.category}${breadthIndicator}`);
        lines.push(`    Rules: ${cat.rulesViolated}, Findings: ${cat.findingCount}`);
        lines.push(`    Penalty: ${cat.totalPenalty.toFixed(1)}`);
      }
    }
  }
  
  // Penalty rationales
  if (rating.penaltyRationales.length > 0) {
    lines.push('');
    lines.push(chalk.bold('Penalty Rationales:'));
    for (const rationale of rating.penaltyRationales) {
      const icon = rationale.type === 'diminishing-returns' ? '💡' : '⚠';
      lines.push(`  ${icon} ${rationale.description}`);
      if (rationale.affectedItems.length > 0) {
        lines.push(chalk.gray(`    Affects: ${rationale.affectedItems.slice(0, 3).join(', ')}`));
      }
    }
  }
  
  return lines.join('\n');
}

/**
 * Format the summary section
 */
function formatSummary(result: FindingsResult): string {
  const lines: string[] = [];
  const { summary, scannedFiles, rating } = result;
  
  lines.push(chalk.bold('Summary:'));
  
  // Add rating if available
  if (rating) {
    const gradeColor = GRADE_COLORS[rating.grade];
    lines.push('');
    lines.push(chalk.bold('Maintainability Rating:'));
    lines.push(`  Grade: ${gradeColor(chalk.bold(rating.grade))} (${gradeColor(rating.finalScore.toFixed(1))}/100)`);
    lines.push(`  ${chalk.gray(getGradeDescription(rating.grade))}`);
    
    if (rating.criticalViolations > 0) {
      lines.push(`  ${chalk.red(`⚠ ${rating.criticalViolations} critical architectural violation(s)`)}`);
    }
    
    // Show penalty breakdown
    lines.push('');
    lines.push(chalk.gray('  Score breakdown:'));
    lines.push(chalk.gray(`    Base: 100 - ${rating.totalBasePenalty.toFixed(1)} (penalties)`));
    if (rating.diminishingReturnsAdjustment > 0) {
      lines.push(chalk.gray(`    + ${rating.diminishingReturnsAdjustment.toFixed(1)} (diminishing returns reduction)`));
    }
    if (rating.hotspotPenalty > 0) {
      lines.push(chalk.gray(`    - ${rating.hotspotPenalty.toFixed(1)} (hotspot concentration)`));
    }
    if (rating.systemicBreadthPenalty > 0) {
      lines.push(chalk.gray(`    - ${rating.systemicBreadthPenalty.toFixed(1)} (systemic breadth)`));
    }
    if (rating.criticalRuleCap !== undefined) {
      lines.push(chalk.gray(`    → Capped at ${rating.criticalRuleCap} (critical rule violations)`));
    }
    lines.push('');
  }
  
  lines.push(`  Files analyzed: ${chalk.white(summary.filesAnalyzed.toString())}`);
  lines.push(`  Files with issues: ${summary.filesWithIssues > 0 
    ? chalk.yellow(summary.filesWithIssues.toString()) 
    : chalk.green(summary.filesWithIssues.toString())}`);
  lines.push(`  Total findings: ${summary.total > 0 
    ? chalk.yellow(summary.total.toString()) 
    : chalk.green(summary.total.toString())}`);
  
  // Show scanned files
  if (scannedFiles.length > 0) {
    lines.push('');
    lines.push(chalk.bold('Scanned Files:'));
    for (const file of scannedFiles) {
      lines.push(`  ${chalk.gray('•')} ${file}`);
    }
  }
  
  if (summary.total > 0) {
    lines.push('');
    lines.push('  By severity:');
    for (const [severity, count] of Object.entries(summary.bySeverity)) {
      if (count > 0) {
        const colorFn = SEVERITY_COLORS[severity as Severity];
        const icon = SEVERITY_ICONS[severity as Severity];
        lines.push(`    ${icon} ${severity.padEnd(8)} ${colorFn(count.toString())}`);
      }
    }
    
    lines.push('');
    lines.push('  By rule:');
    for (const [ruleId, count] of Object.entries(summary.byRule)) {
      lines.push(`    • ${ruleId}: ${chalk.white(count.toString())}`);
    }
  }
  
  return lines.join('\n');
}

/**
 * Get description for a grade
 */
function getGradeDescription(grade: MaintainabilityGrade): string {
  switch (grade) {
    case 'A': return 'Excellent maintainability';
    case 'B': return 'Good maintainability with minor issues';
    case 'C': return 'Acceptable maintainability with notable issues';
    case 'D': return 'Poor maintainability, refactoring recommended';
    case 'F': return 'Critical maintainability issues';
  }
}

/**
 * Format a single finding
 */
function formatFinding(
  finding: Finding,
  options: { showCode: boolean; showSuggestions: boolean; verbose: boolean }
): string {
  const lines: string[] = [];
  const { showSuggestions, verbose } = options;
  
  const colorFn = SEVERITY_COLORS[finding.severity];
  const icon = SEVERITY_ICONS[finding.severity];
  
  // Location
  const location = `${finding.range.startLine}:${finding.range.startColumn}`;
  lines.push(`  ${colorFn(icon)} ${chalk.gray(location)} ${finding.title}`);
  
  // Message
  if (verbose) {
    lines.push(`    ${chalk.gray(finding.message)}`);
  }
  
  // Symbol name
  if (finding.symbolName && verbose) {
    lines.push(`    Symbol: ${chalk.cyan(finding.symbolName)}`);
  }
  
  // Auto-fix indicator
  if (finding.fix?.isAutoFixable) {
    lines.push(`    ${chalk.green('🔧 Auto-fixable')}`);
  }
  
  // Suggestions
  if (showSuggestions && finding.suggestedActions && finding.suggestedActions.length > 0) {
    lines.push(`    ${chalk.gray('Suggestions:')}`);
    for (const action of finding.suggestedActions.slice(0, 2)) {
      lines.push(`      • ${action.description}`);
    }
  }
  
  return lines.join('\n');
}

/**
 * Group findings by file
 */
function groupByFile(findings: Finding[]): Record<string, Finding[]> {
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

/**
 * Print findings to console
 */
export function printTerminal(result: FindingsResult, options: TerminalReporterOptions = {}): void {
  console.log(formatTerminal(result, options));
}
