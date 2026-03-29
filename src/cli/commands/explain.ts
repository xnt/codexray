/**
 * Explain command for Codexray CLI
 * 
 * Provides information about rules and findings.
 */

import { Command } from 'commander';
import { getAvailableRules } from '../../core/analyzer.js';
import { ruleRegistry } from '../../rules/registry.js';

export interface ExplainCommandOptions {
  rule?: string;
}

export function createExplainCommand(): Command {
  const command = new Command('explain')
    .description('Explain rules or specific findings')
    .argument('[rule]', 'Rule ID to explain (optional)')
    .action(async (ruleId: string | undefined) => {
      await runExplain(ruleId);
    });
  
  return command;
}

async function runExplain(ruleId: string | undefined): Promise<void> {
  if (ruleId) {
    // Explain specific rule
    const rule = ruleRegistry.get(ruleId);
    
    if (!rule) {
      console.error(`Rule "${ruleId}" not found.`);
      console.log('\nAvailable rules:');
      const rules = getAvailableRules();
      for (const r of rules) {
        console.log(`  - ${r.id}`);
      }
      process.exit(1);
    }
    
    console.log(`\nRule: ${rule.name}`);
    console.log(`ID: ${rule.id}`);
    console.log(`\nDescription:`);
    console.log(`  ${rule.description}`);
    console.log(`\nDefault Severity: ${rule.defaultSeverity}`);
    console.log(`\nDefault Options:`);
    console.log(`  ${JSON.stringify(rule.defaultConfig.options, null, 2)}`);
    
    const hasAutoFix = 'canAutoFix' in rule && 'generateFix' in rule;
    console.log(`\nAuto-fix: ${hasAutoFix ? 'Yes' : 'No'}`);
    
    console.log('\nConfiguration Example:');
    console.log(`  // In codexray.config.json`);
    console.log(`  {`);
    console.log(`    "rules": {`);
    console.log(`      "${rule.id}": {`);
    console.log(`        "enabled": true,`);
    console.log(`        "severity": "${rule.defaultSeverity}",`);
    console.log(`        "options": ${JSON.stringify(rule.defaultConfig.options)}`);
    console.log(`      }`);
    console.log(`    }`);
    console.log(`  }`);
    console.log('');
  } else {
    // List all rules
    const rules = getAvailableRules();
    
    console.log('\nAvailable Rules:\n');
    
    for (const rule of rules) {
      console.log(`  ${rule.id}`);
      console.log(`    ${rule.description}`);
      console.log(`    Severity: ${rule.defaultSeverity} | Auto-fix: ${rule.hasAutoFix ? 'Yes' : 'No'}`);
      console.log('');
    }
    
    console.log('Run `codexray explain <rule-id>` for more details on a specific rule.\n');
  }
}
