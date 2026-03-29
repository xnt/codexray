/**
 * Fix application logic for Codexray
 * 
 * Applies auto-fixes to source files.
 */

import * as fs from 'fs';
import type { Finding } from '../findings/types.js';
import type { FixPlan, FixResult, FixReport, FixOptions } from './types.js';
import { ruleRegistry } from '../rules/registry.js';
import { isAutoFixable } from '../rules/implementations/prefer-early-return.js';
import { loadSourceFile } from '../core/project-loader.js';

/**
 * Create fix plans for auto-fixable findings
 */
export function createFixPlans(findings: Finding[]): FixPlan[] {
  const plans: FixPlan[] = [];
  
  for (const finding of findings) {
    if (!finding.fix?.isAutoFixable) {
      continue;
    }
    
    const rule = ruleRegistry.get(finding.ruleId);
    if (!rule || !isAutoFixable(rule)) {
      continue;
    }
    
    // Load the source file
    const sourceFile = loadSourceFile(finding.filePath);
    if (!sourceFile) {
      continue;
    }
    
    // Generate the fix
    const fixEdits = rule.generateFix(finding, sourceFile);
    if (!fixEdits) {
      continue;
    }
    
    plans.push({
      findingId: finding.id,
      description: fixEdits.description,
      isSafe: true,
      risk: 'low',
      edits: fixEdits.edits,
      filePath: finding.filePath
    });
  }
  
  return plans;
}

/**
 * Apply a single fix plan to a file
 */
export function applyFix(plan: FixPlan, options: FixOptions): FixResult {
  try {
    const filePath = plan.filePath;
    
    // Read current content
    const originalContent = fs.readFileSync(filePath, 'utf-8');
    
    // Create backup if requested
    if (options.createBackup) {
      fs.writeFileSync(`${filePath}.bak`, originalContent, 'utf-8');
    }
    
    // Apply edits (in reverse order to preserve positions)
    const sortedEdits = [...plan.edits].sort((a, b) => b.start - a.start);
    
    let newContent = originalContent;
    for (const edit of sortedEdits) {
      newContent = newContent.slice(0, edit.start) + edit.newText + newContent.slice(edit.end);
    }
    
    // In dry-run mode, don't actually write
    if (options.mode === 'dry-run') {
      return {
        success: true,
        findingId: plan.findingId,
        originalContent
      };
    }
    
    // Write the fixed content
    fs.writeFileSync(filePath, newContent, 'utf-8');
    
    return {
      success: true,
      findingId: plan.findingId,
      originalContent
    };
  } catch (error) {
    return {
      success: false,
      findingId: plan.findingId,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Apply all fixes to findings
 */
export function applyFixes(
  findings: Finding[],
  options: FixOptions
): FixReport {
  const plans = createFixPlans(findings);
  const results: FixResult[] = [];
  let successful = 0;
  let failed = 0;
  let skipped = 0;
  
  // Filter by rules if specified
  const filteredPlans = options.rules
    ? plans.filter(p => {
        const finding = findings.find(f => f.id === p.findingId);
        return finding && options.rules!.includes(finding.ruleId);
      })
    : plans;
  
  // Group by file to apply fixes efficiently
  const byFile = groupByFile(filteredPlans);
  
  for (const filePlans of Object.values(byFile)) {
    for (const plan of filePlans) {
      const result = applyFix(plan, options);
      results.push(result);
      
      if (result.success) {
        successful++;
      } else {
        failed++;
      }
    }
  }
  
  return {
    results,
    summary: {
      total: filteredPlans.length,
      successful,
      failed,
      skipped
    },
    timestamp: new Date().toISOString()
  };
}

/**
 * Group fix plans by file
 */
function groupByFile(plans: FixPlan[]): Record<string, FixPlan[]> {
  const grouped: Record<string, FixPlan[]> = {};
  
  for (const plan of plans) {
    if (!grouped[plan.filePath]) {
      grouped[plan.filePath] = [];
    }
    grouped[plan.filePath].push(plan);
  }
  
  return grouped;
}

/**
 * Preview what a fix would do (dry-run)
 */
export function previewFix(plan: FixPlan): string {
  const content = fs.readFileSync(plan.filePath, 'utf-8');
  
  // Apply edits to get preview
  const sortedEdits = [...plan.edits].sort((a, b) => b.start - a.start);
  let newContent = content;
  
  for (const edit of sortedEdits) {
    newContent = newContent.slice(0, edit.start) + edit.newText + newContent.slice(edit.end);
  }
  
  return newContent;
}

/**
 * Get the diff between original and fixed content
 */
export function getFixDiff(plan: FixPlan): { original: string; fixed: string } {
  const original = fs.readFileSync(plan.filePath, 'utf-8');
  const fixed = previewFix(plan);
  
  return { original, fixed };
}
