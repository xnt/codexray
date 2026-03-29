/**
 * Fix command for Codexray CLI
 */

import { Command } from 'commander';
import { scanProject } from '../../core/scanner.js';
import { analyze, getAutoFixableFindings } from '../../core/analyzer.js';
import { applyFixes, createFixPlans, previewFix } from '../../fixes/apply.js';
import type { FixOptions } from '../../fixes/types.js';

export interface FixCommandOptions {
  dryRun?: boolean;
  rules?: string;
  backup?: boolean;
}

export function createFixCommand(): Command {
  const command = new Command('fix')
    .description('Apply auto-fixes to code issues')
    .argument('<path>', 'Path to the TypeScript project or file')
    .option('-d, --dry-run', 'Preview fixes without applying them', false)
    .option('-r, --rules <rules>', 'Comma-separated list of rules to fix')
    .option('-b, --backup', 'Create backup files before fixing', false)
    .action(async (targetPath: string, options: FixCommandOptions) => {
      await runFix(targetPath, options);
    });
  
  return command;
}

async function runFix(targetPath: string, options: FixCommandOptions): Promise<void> {
  const { dryRun, rules, backup } = options;
  
  // Parse rules if provided
  const rulesList = rules?.split(',').map(r => r.trim()).filter(Boolean);
  
  try {
    // Scan and analyze
    const scanResult = scanProject(targetPath);
    const analyzeResult = analyze(scanResult);
    
    // Get auto-fixable findings
    const fixableFindings = getAutoFixableFindings(analyzeResult.findings);
    
    if (fixableFindings.length === 0) {
      console.log('No auto-fixable issues found.');
      scanResult.project.dispose();
      return;
    }
    
    console.log(`Found ${fixableFindings.length} auto-fixable issue(s).\n`);
    
    // Create fix plans
    const plans = createFixPlans(fixableFindings);
    
    // Filter by rules if specified
    const filteredPlans = rulesList
      ? plans.filter(p => {
          const finding = fixableFindings.find(f => f.id === p.findingId);
          return finding && rulesList.includes(finding.ruleId);
        })
      : plans;
    
    if (filteredPlans.length === 0) {
      console.log('No fixes to apply for the specified rules.');
      scanResult.project.dispose();
      return;
    }
    
    // Dry-run mode: show previews
    if (dryRun) {
      console.log('Dry-run mode: showing what would be fixed\n');
      
      for (const plan of filteredPlans) {
        const finding = fixableFindings.find(f => f.id === plan.findingId);
        console.log(`\n${finding?.title}`);
        console.log(`File: ${plan.filePath}`);
        console.log(`Fix: ${plan.description}`);
        console.log('\n--- Preview ---');
        console.log(previewFix(plan));
        console.log('---\n');
      }
      
      console.log(`\nWould apply ${filteredPlans.length} fix(es).`);
      scanResult.project.dispose();
      return;
    }
    
    // Apply fixes
    const fixOptions: FixOptions = {
      mode: 'apply',
      rules: rulesList,
      createBackup: backup
    };
    
    const report = applyFixes(fixableFindings, fixOptions);
    
    // Show results
    console.log('\nFix Results:');
    console.log(`  Successful: ${report.summary.successful}`);
    console.log(`  Failed: ${report.summary.failed}`);
    console.log(`  Skipped: ${report.summary.skipped}`);
    
    if (report.summary.failed > 0) {
      console.log('\nFailed fixes:');
      for (const result of report.results) {
        if (!result.success && result.error) {
          console.log(`  - ${result.findingId}: ${result.error}`);
        }
      }
    }
    
    // Cleanup
    scanResult.project.dispose();
    
    // Exit with error if any fixes failed
    if (report.summary.failed > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    process.exit(1);
  }
}
