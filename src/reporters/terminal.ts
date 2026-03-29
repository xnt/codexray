/**
 * Terminal reporter for Codexray
 * 
 * Outputs findings in a human-readable format for the terminal.
 */

import type { Finding, FindingsResult, Severity } from '../findings/types.js';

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

export interface TerminalReporterOptions {
  /** Show code snippets */
  showCode?: boolean;
  
  /** Max findings to show */
  maxFindings?: number;
  
  /** Show suggestions */
  showSuggestions?: boolean;
  
  /** Verbose output */
  verbose?: boolean;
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
    verbose = false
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
  lines.push('');
  
  return lines.join('\n');
}

/**
 * Format the summary section
 */
function formatSummary(result: FindingsResult): string {
  const lines: string[] = [];
  const { summary, scannedFiles } = result;
  
  lines.push(chalk.bold('Summary:'));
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
