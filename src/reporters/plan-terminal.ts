/**
 * Terminal reporter for RefactorPlan output.
 *
 * Prints a human-readable, colour-coded summary of the refactor plan.
 */

import type { RefactorPlan, PlanItem, ImpactLevel, EffortLevel } from '../planner/types.js';

const chalk = require('chalk');

// ---------------------------------------------------------------------------
// Colour helpers
// ---------------------------------------------------------------------------

const IMPACT_COLORS: Record<ImpactLevel, typeof chalk> = {
  high: chalk.red,
  medium: chalk.yellow,
  low: chalk.green,
};

const EFFORT_COLORS: Record<EffortLevel, typeof chalk> = {
  high: chalk.red,
  medium: chalk.yellow,
  low: chalk.green,
};

const SCOPE_ICONS: Record<string, string> = {
  repository: '🏢',
  module: '📦',
  file: '📄',
  symbol: '🔧',
};

function confidenceBar(value: number): string {
  const filled = Math.round(value * 10);
  return chalk.cyan('█'.repeat(filled)) + chalk.gray('░'.repeat(10 - filled));
}

// ---------------------------------------------------------------------------
// Format functions
// ---------------------------------------------------------------------------

export interface PlanTerminalOptions {
  /** Show full rationale and steps (default: true) */
  verbose?: boolean;
  /** Maximum items to display */
  maxItems?: number;
}

/**
 * Format a RefactorPlan for terminal output.
 */
export function formatPlanTerminal(
  plan: RefactorPlan,
  options: PlanTerminalOptions = {},
): string {
  const { verbose = true, maxItems } = options;
  const lines: string[] = [];

  // Header
  lines.push('');
  lines.push(chalk.bold.cyan('╔═══════════════════════════════════════════════════════════════╗'));
  lines.push(chalk.bold.cyan('║') + chalk.bold.white('                   Codexray Refactor Plan                      ') + chalk.bold.cyan('║'));
  lines.push(chalk.bold.cyan('╚═══════════════════════════════════════════════════════════════╝'));
  lines.push('');

  // Summary
  lines.push(chalk.bold('Summary:'));
  lines.push(`  Plan items: ${chalk.white(plan.summary.totalPlanItems.toString())}`);
  lines.push(`  Findings considered: ${chalk.white(plan.summary.totalFindingsConsidered.toString())}`);
  lines.push(`  Generated: ${chalk.gray(plan.summary.generatedAt)}`);
  lines.push('');

  if (plan.items.length === 0) {
    lines.push(chalk.green('✨ No refactoring recommendations. The codebase looks healthy!'));
    lines.push('');
    return lines.join('\n');
  }

  // Items
  const itemsToShow = maxItems ? plan.items.slice(0, maxItems) : plan.items;

  lines.push(chalk.bold('Refactoring Recommendations (by priority):'));
  lines.push(chalk.gray('─'.repeat(60)));

  for (let i = 0; i < itemsToShow.length; i++) {
    const item = itemsToShow[i];
    lines.push('');
    lines.push(formatPlanItem(item, i + 1, verbose));
  }

  if (maxItems && plan.items.length > maxItems) {
    lines.push('');
    lines.push(chalk.gray(`... and ${plan.items.length - maxItems} more plan items`));
  }

  // Footer
  lines.push('');
  lines.push(chalk.gray('─'.repeat(60)));
  lines.push(chalk.gray('made with Grok & Codexray [https://github.com/xnt/codexray] by Vicente Plata [https://x.com/xnt]'));
  lines.push('');

  return lines.join('\n');
}

/**
 * Format a single plan item.
 */
function formatPlanItem(item: PlanItem, index: number, verbose: boolean): string {
  const lines: string[] = [];
  const icon = SCOPE_ICONS[item.scope.type] ?? '•';

  // Title line
  lines.push(
    `  ${chalk.bold.white(`#${index}`)} ${icon} ${chalk.bold(item.title)}`,
  );

  // Metadata line
  const impactStr = IMPACT_COLORS[item.estimatedImpact](item.estimatedImpact.toUpperCase());
  const effortStr = EFFORT_COLORS[item.estimatedEffort](item.estimatedEffort);
  const priorityStr = chalk.white(item.priority.toFixed(1));

  lines.push(
    `     Impact: ${impactStr}  |  Effort: ${effortStr}  |  Priority: ${priorityStr}  |  Confidence: ${confidenceBar(item.confidence)} ${(item.confidence * 100).toFixed(0)}%`,
  );
  lines.push(
    `     Scope: ${chalk.cyan(item.scope.type)} → ${chalk.white(item.scope.identifier)}`,
  );
  lines.push(
    `     Findings: ${chalk.white(item.contributingFindings.length.toString())} contributing`,
  );

  if (verbose) {
    // Rationale
    lines.push('');
    lines.push(`     ${chalk.bold('Why:')}`);
    // Word-wrap rationale at ~70 chars
    const wrapped = wordWrap(item.rationale, 65);
    for (const line of wrapped) {
      lines.push(`       ${chalk.gray(line)}`);
    }

    // Proposed steps
    lines.push('');
    lines.push(`     ${chalk.bold('Steps:')}`);
    for (let s = 0; s < item.proposedSteps.length; s++) {
      lines.push(`       ${chalk.cyan(`${s + 1}.`)} ${item.proposedSteps[s]}`);
    }
  }

  lines.push(`     ${chalk.gray('─'.repeat(50))}`);
  return lines.join('\n');
}

/**
 * Print plan to console.
 */
export function printPlanTerminal(
  plan: RefactorPlan,
  options: PlanTerminalOptions = {},
): void {
  console.log(formatPlanTerminal(plan, options));
}

// ---------------------------------------------------------------------------
// Utility
// ---------------------------------------------------------------------------

function wordWrap(text: string, width: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (current.length + word.length + 1 > width && current.length > 0) {
      lines.push(current);
      current = word;
    } else {
      current = current.length > 0 ? `${current} ${word}` : word;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}
