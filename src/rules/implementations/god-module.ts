/**
 * god-module rule
 * 
 * Detects files that are doing too much (high line count, many exports,
 * many functions, many imports from different areas).
 * 
 * Scoring:
 * - Lines: +1 for >300, +2 for >600
 * - Exports: +1 for >8, +2 for >15
 * - Functions/methods: +1 for >10
 * - Classes: +1 for >2
 * - Top-level statements: +1 for >20
 * - Import areas: +1 for >8
 * 
 * A score of 3+ triggers a finding.
 */

import type { Rule, RuleContext, RuleResult } from '../types.js';
import type { Finding } from '../../findings/types.js';
import { analyzeGodModuleSignals } from '../../utils/scoring-helpers.js';

export interface GodModuleOptions {
  /** Minimum score to trigger finding (default: 3) */
  minScore?: number;
}

function createFinding(
  context: RuleContext,
  analysis: {
    lineCount: number;
    exportCount: number;
    functionCount: number;
    methodCount: number;
    classCount: number;
    importAreaCount: number;
    topLevelStatementCount: number;
    score: number;
  }
): Finding {
  const reasons: string[] = [];
  
  if (analysis.lineCount > 600) {
    reasons.push(`${analysis.lineCount} lines`);
  } else if (analysis.lineCount > 300) {
    reasons.push(`${analysis.lineCount} lines`);
  }
  
  if (analysis.exportCount > 15) {
    reasons.push(`${analysis.exportCount} exports`);
  } else if (analysis.exportCount > 8) {
    reasons.push(`${analysis.exportCount} exports`);
  }
  
  if (analysis.functionCount + analysis.methodCount > 10) {
    reasons.push(`${analysis.functionCount + analysis.methodCount} functions/methods`);
  }
  
  if (analysis.classCount > 2) {
    reasons.push(`${analysis.classCount} classes`);
  }
  
  if (analysis.importAreaCount > 8) {
    reasons.push(`imports from ${analysis.importAreaCount} different areas`);
  }
  
  return {
    id: context.generateId(),
    ruleId: 'god-module',
    severity: context.config.severity ?? 'warning',
    confidence: 'medium',
    magnitude: {
      value: analysis.score,
      threshold: 3,
      unit: 'god module score',
      severityRatio: analysis.score / 3
    },
    title: `File appears to be a "god module" (score: ${analysis.score})`,
    message: `This file has ${reasons.join(', ')}. ` +
      `Consider splitting into smaller, focused modules with single responsibilities. ` +
      `God modules are hard to understand, test, and maintain.`,
    filePath: context.filePath,
    symbolName: undefined,
    range: {
      startLine: 1,
      startColumn: 0,
      endLine: context.sourceFile.getEndLineNumber(),
      endColumn: 0
    },
    suggestedActions: [
      {
        description: 'Split into smaller modules organized by responsibility',
        priority: 'high'
      },
      {
        description: 'Identify distinct features and extract each to its own file',
        priority: 'high'
      },
      {
        description: 'Consider using a directory with index.ts for related functionality',
        priority: 'medium'
      }
    ],
    metadata: {
      score: analysis.score,
      lineCount: analysis.lineCount,
      exportCount: analysis.exportCount,
      functionCount: analysis.functionCount,
      methodCount: analysis.methodCount,
      classCount: analysis.classCount,
      importAreaCount: analysis.importAreaCount,
      topLevelStatementCount: analysis.topLevelStatementCount
    }
  };
}

export const godModuleRule: Rule = {
  id: 'god-module',
  name: 'God Module',
  description: 'Detects files that are doing too much',
  defaultSeverity: 'warning',
  defaultConfig: {
    enabled: true,
    options: {
      minScore: 3
    }
  },
  ratingMetadata: {
    category: 'architecture',
    baseWeight: 10,
    isCritical: true,
    scoreCap: 70, // Can't score above 70 if god modules exist
    defaultConfidence: 'medium',
    supportsMagnitude: true,
    diminishingReturnsThreshold: 1 // Each god module is significant
  },
  
  check(context: RuleContext): RuleResult {
    const findings: Finding[] = [];
    const minScore = (context.config.options?.minScore as number) ?? 3;
    
    const analysis = analyzeGodModuleSignals(context.sourceFile);
    
    if (analysis.score >= minScore) {
      findings.push(createFinding(context, analysis));
    }
    
    return { findings };
  }
};
