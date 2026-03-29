/**
 * mixed-abstraction-levels rule
 * 
 * Detects functions that mix high-level orchestration with low-level
 * implementation details, making them harder to understand and test.
 * 
 * High-level signals: function calls, branching, orchestration verbs in name
 * Low-level signals: loops, new expressions, property assignments, string formatting
 */

import type { Rule, RuleContext, RuleResult } from '../types.js';
import type { Finding } from '../../findings/types.js';
import { getFunctions, getFunctionName, FunctionLikeNode } from '../../utils/ast-helpers.js';
import { getHighLevelSignals, getLowLevelSignals } from '../../utils/scoring-helpers.js';

export interface MixedAbstractionLevelsOptions {
  /** Minimum high-level score to consider (default: 1) */
  minHighLevelScore?: number;
  /** Minimum low-level score to consider (default: 2) */
  minLowLevelScore?: number;
}

function createFinding(
  func: FunctionLikeNode,
  context: RuleContext,
  highLevel: { score: number; signals: string[] },
  lowLevel: { score: number; signals: string[] }
): Finding {
  const functionName = getFunctionName(func);
  const startLine = func.getStartLineNumber();
  const endLine = func.getEndLineNumber();
  const combinedScore = highLevel.score + lowLevel.score;
  
  return {
    id: context.generateId(),
    ruleId: 'mixed-abstraction-levels',
    severity: context.config.severity ?? 'warning',
    confidence: 'medium',
    magnitude: {
      value: combinedScore,
      threshold: 3,
      unit: 'abstraction signals',
      severityRatio: combinedScore / 3
    },
    title: functionName
      ? `Function "${functionName}" mixes abstraction levels`
      : `Anonymous function mixes abstraction levels`,
    message: `This function contains both high-level orchestration (${highLevel.signals.join(', ')}) ` +
      `and low-level implementation (${lowLevel.signals.join(', ')}). ` +
      `Consider separating into a coordinator function and worker functions.`,
    filePath: context.filePath,
    symbolName: functionName,
    range: {
      startLine,
      startColumn: func.getStart() - func.getStartLineNumber(),
      endLine,
      endColumn: func.getEnd() - func.getEndLineNumber()
    },
    suggestedActions: [
      {
        description: 'Extract low-level logic into separate helper functions',
        priority: 'high'
      },
      {
        description: 'Keep the orchestration logic at the top level',
        priority: 'medium'
      },
      {
        description: 'Consider if the function has multiple responsibilities',
        priority: 'medium'
      }
    ],
    metadata: {
      functionName,
      highLevelScore: highLevel.score,
      highLevelSignals: highLevel.signals,
      lowLevelScore: lowLevel.score,
      lowLevelSignals: lowLevel.signals
    }
  };
}

export const mixedAbstractionLevelsRule: Rule = {
  id: 'mixed-abstraction-levels',
  name: 'Mixed Abstraction Levels',
  description: 'Detects functions that mix high-level orchestration with low-level implementation',
  defaultSeverity: 'warning',
  defaultConfig: {
    enabled: true,
    options: {
      minHighLevelScore: 1,
      minLowLevelScore: 2
    }
  },
  ratingMetadata: {
    category: 'maintainability',
    baseWeight: 7,
    isCritical: false,
    defaultConfidence: 'medium',
    supportsMagnitude: true,
    diminishingReturnsThreshold: 3
  },
  
  check(context: RuleContext): RuleResult {
    const findings: Finding[] = [];
    const minHighLevelScore = (context.config.options?.minHighLevelScore as number) ?? 1;
    const minLowLevelScore = (context.config.options?.minLowLevelScore as number) ?? 2;
    
    const functions = getFunctions(context.sourceFile);
    
    for (const func of functions) {
      // Only check functions with bodies
      const body = func.getBody();
      if (!body) continue;
      
      const highLevel = getHighLevelSignals(func);
      const lowLevel = getLowLevelSignals(func);
      
      // Flag if both high-level and low-level signals are present
      if (highLevel.score >= minHighLevelScore && lowLevel.score >= minLowLevelScore) {
        findings.push(createFinding(func, context, highLevel, lowLevel));
      }
    }
    
    return { findings };
  }
};
