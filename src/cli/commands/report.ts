/**
 * Report command for Codexray CLI
 */

import { Command } from 'commander';
import { scanProject } from '../../core/scanner.js';
import { analyze } from '../../core/analyzer.js';
import { formatTerminal } from '../../reporters/terminal.js';
import { formatJson, writeJsonToFile } from '../../reporters/json.js';
import { formatHtml } from '../../reporters/html.js';
import * as fs from 'fs';

export interface ReportCommandOptions {
  format?: 'terminal' | 'json' | 'html';
  output?: string;
  title?: string;
}

export function createReportCommand(): Command {
  const command = new Command('report')
    .description('Generate a report of code health issues')
    .argument('<path>', 'Path to the TypeScript project')
    .option('-f, --format <format>', 'Output format (terminal, json, html)', 'terminal')
    .option('-o, --output <file>', 'Output file path')
    .option('-t, --title <title>', 'Report title', 'Codexray Report')
    .action(async (targetPath: string, options: ReportCommandOptions) => {
      await runReport(targetPath, options);
    });

  return command;
}

async function runReport(targetPath: string, options: ReportCommandOptions): Promise<void> {
  const { format = 'terminal', output, title } = options;

  try {
    // Scan and analyze
    const scanResult = scanProject(targetPath);
    const analyzeResult = analyze(scanResult);

    // Generate report based on format
    let reportContent: string;

    switch (format) {
      case 'json':
        reportContent = formatJson(analyzeResult, { pretty: true });
        break;
      case 'html':
        reportContent = formatHtml(analyzeResult, {
          title,
          includeCharts: true,
          includeJiraTemplates: true
        });
        break;
      case 'terminal':
      default:
        reportContent = formatTerminal(analyzeResult, { verbose: true });
        break;
    }

    // Output
    if (output) {
      if (format === 'json') {
        writeJsonToFile(analyzeResult, output, { pretty: true });
      } else {
        fs.writeFileSync(output, reportContent, 'utf-8');
      }
      console.log(`Report written to ${output}`);
    } else {
      console.log(reportContent);
    }

    // Cleanup
    scanResult.project.dispose();
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    process.exit(1);
  }
}
