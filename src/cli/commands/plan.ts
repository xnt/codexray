/**
 * Plan command for Codexray CLI
 *
 * Runs analysis and generates a structured refactor plan.
 */

import { Command } from 'commander';
import { scanProject } from '../../core/scanner.js';
import { analyze } from '../../core/analyzer.js';
import { createRefactorPlan } from '../../planner/planner.js';
import { SymbolIndex } from '../../symbols/symbol-index.js';
import { printPlanTerminal } from '../../reporters/plan-terminal.js';
import { formatPlanJson, writePlanJsonToFile } from '../../reporters/plan-json.js';
import { formatPlanHtml } from '../../reporters/plan-html.js';
import * as fs from 'fs';

export interface PlanCommandOptions {
  format?: 'terminal' | 'json' | 'html';
  output?: string;
  rules?: string;
  verbose?: boolean;
}

export function createPlanCommand(): Command {
  const command = new Command('plan')
    .description('Generate a refactor plan from code analysis findings')
    .argument('<path>', 'Path to the TypeScript project or file')
    .option('-f, --format <format>', 'Output format (terminal, json, html)', 'terminal')
    .option('-o, --output <file>', 'Output file path (defaults to stdout)')
    .option('-r, --rules <rules>', 'Comma-separated list of rules to run')
    .option('-v, --verbose', 'Show verbose output', true)
    .action(async (targetPath: string, options: PlanCommandOptions) => {
      await runPlan(targetPath, options);
    });

  return command;
}

async function runPlan(
  targetPath: string,
  options: PlanCommandOptions,
): Promise<void> {
  const { format = 'terminal', output, rules, verbose } = options;

  // Parse rules if provided
  const rulesList = rules?.split(',').map((r) => r.trim()).filter(Boolean);

  try {
    // 1. Scan the project
    const scanResult = scanProject(targetPath);

    // 2. Analyze
    const analyzeResult = analyze(scanResult, {
      rules: rulesList,
    });

    // 3. Build the symbol index for symbol-aware planning
    const symbolIndex = SymbolIndex.build(
      scanResult.files.map((f) => ({
        sourceFile: f.sourceFile,
        relativePath: f.relativePath,
      })),
    );

    // 4. Generate refactor plan (with symbol-aware clustering)
    const plan = createRefactorPlan(analyzeResult, { symbolIndex });

    // 5. Output based on format
    switch (format) {
      case 'json': {
        const json = formatPlanJson(plan, { pretty: true });
        if (output) {
          writePlanJsonToFile(plan, output, { pretty: true });
          console.log(`Plan written to ${output}`);
        } else {
          console.log(json);
        }
        break;
      }
      case 'html': {
        const html = formatPlanHtml(plan, {
          title: 'Codexray Refactor Plan',
        });
        if (output) {
          fs.writeFileSync(output, html, 'utf-8');
          console.log(`Plan written to ${output}`);
        } else {
          console.log(html);
        }
        break;
      }
      case 'terminal':
      default: {
        printPlanTerminal(plan, { verbose });
        break;
      }
    }

    // Cleanup
    scanResult.project.dispose();
  } catch (error) {
    console.error(
      `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
    );
    process.exit(1);
  }
}
