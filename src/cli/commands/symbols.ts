/**
 * Symbols command for Codexray CLI
 *
 * Scans a project, builds the SymbolIndex, and visualises the
 * discovered symbols and their relationships.
 */

import { Command } from 'commander';
import { scanProject } from '../../core/scanner.js';
import { SymbolIndex } from '../../symbols/symbol-index.js';
import { printSymbolsTerminal } from '../../reporters/symbols-terminal.js';
import { formatSymbolsHtml } from '../../reporters/symbols-html.js';
import * as fs from 'fs';

export interface SymbolsCommandOptions {
  format?: 'terminal' | 'html';
  output?: string;
}

export function createSymbolsCommand(): Command {
  const command = new Command('symbols')
    .description('Discover and visualise symbols in a TypeScript project')
    .argument('<path>', 'Path to the TypeScript project')
    .option('-f, --format <format>', 'Output format (terminal, html)', 'terminal')
    .option('-o, --output <file>', 'Output file path (defaults to stdout)')
    .action(async (targetPath: string, options: SymbolsCommandOptions) => {
      await runSymbols(targetPath, options);
    });

  return command;
}

async function runSymbols(
  targetPath: string,
  options: SymbolsCommandOptions,
): Promise<void> {
  const { format = 'terminal', output } = options;

  try {
    // 1. Scan the project
    const scanResult = scanProject(targetPath);

    // 2. Build the symbol index
    const symbolIndex = SymbolIndex.build(
      scanResult.files.map((f) => ({
        sourceFile: f.sourceFile,
        relativePath: f.relativePath,
      })),
    );

    // 3. Output
    switch (format) {
      case 'html': {
        const html = formatSymbolsHtml(symbolIndex, {
          title: `Codexray Symbols — ${targetPath}`,
        });
        if (output) {
          fs.writeFileSync(output, html, 'utf-8');
          console.log(`Symbol report written to ${output}`);
        } else {
          console.log(html);
        }
        break;
      }
      case 'terminal':
      default: {
        printSymbolsTerminal(symbolIndex);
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
