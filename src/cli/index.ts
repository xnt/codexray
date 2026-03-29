#!/usr/bin/env node

/**
 * Codexray CLI Entry Point
 * 
 * A local-first code-health and refactoring analysis tool for TypeScript repositories.
 */

import { Command } from 'commander';
import { createScanCommand, createFixCommand, createReportCommand, createExplainCommand, createPlanCommand, createSymbolsCommand } from './commands/index.js';

// Create the main program
const program = new Command();

program
  .name('codexray')
  .description('A local-first code-health and refactoring analysis tool for TypeScript repositories')
  .version('0.1.0');

// Add commands
program.addCommand(createScanCommand());
program.addCommand(createFixCommand());
program.addCommand(createReportCommand());
program.addCommand(createExplainCommand());
program.addCommand(createPlanCommand());
program.addCommand(createSymbolsCommand());

// Parse and run
program.parse(process.argv);
