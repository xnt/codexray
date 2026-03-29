/**
 * Scan command for Codexray CLI
 */

import { Command } from 'commander';
import { scanProject } from '../../core/scanner.js';
import { analyze } from '../../core/analyzer.js';
import { printTerminal } from '../../reporters/terminal.js';
import { formatJson, writeJsonToFile } from '../../reporters/json.js';

export interface ScanCommandOptions {
  format?: 'terminal' | 'json';
  output?: string;
  rules?: string;
  verbose?: boolean;
}

export function createScanCommand(): Command {
  const command = new Command('scan')
    .description('Scan a TypeScript project for code health issues')
    .argument('<path>', 'Path to the TypeScript project or file')
    .option('-f, --format <format>', 'Output format (terminal, json)', 'terminal')
    .option('-o, --output <file>', 'Output file path (defaults to stdout)')
    .option('-r, --rules <rules>', 'Comma-separated list of rules to run')
    .option('-v, --verbose', 'Show verbose output', false)
    .action(async (targetPath: string, options: ScanCommandOptions) => {
      await runScan(targetPath, options);
    });
  
  return command;
}

async function runScan(targetPath: string, options: ScanCommandOptions): Promise<void> {
  const { format = 'terminal', output, rules, verbose } = options;
  
  // Parse rules if provided
  const rulesList = rules?.split(',').map(r => r.trim()).filter(Boolean);
  
  try {
    // Scan the project
    const scanResult = scanProject(targetPath);
    
    // Analyze
    const analyzeResult = analyze(scanResult, {
      rules: rulesList
    });
    
    // Output results
    if (format === 'json') {
      const json = formatJson(analyzeResult, { pretty: true });
      
      if (output) {
        writeJsonToFile(analyzeResult, output, { pretty: true });
        console.log(`Results written to ${output}`);
      } else {
        console.log(json);
      }
    } else {
      printTerminal(analyzeResult, { verbose });
    }
    
    // Cleanup
    scanResult.project.dispose();
    
    // Exit with error code if there are errors
    if (analyzeResult.summary.bySeverity.error > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    process.exit(1);
  }
}
