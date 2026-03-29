/**
 * inconsistent-error-handling rule
 * 
 * Detects when functions in the same file use different error handling strategies,
 * making the codebase harder to understand and maintain.
 * 
 * Strategies detected:
 * - throw: throws exceptions
 * - null-return: returns null on error
 * - undefined-return: returns undefined on error
 * - result-object: returns { ok, data, error } style objects
 * - fallback-in-catch: catches and returns fallback value
 */

import type { Rule, RuleContext, RuleResult } from '../types.js';
import type { Finding } from '../../findings/types.js';
import { 
  analyzeFileErrorHandling, 
  getUniqueStrategies, 
  FunctionErrorStrategy,
  ErrorHandlingStrategy 
} from '../../utils/error-handling-helpers.js';

export interface InconsistentErrorHandlingOptions {
  /** Minimum number of functions to check (default: 2) */
  minFunctionCount?: number;
}

/**
 * Group strategies by type for reporting
 */
function groupStrategiesByType(strategies: FunctionErrorStrategy[]): Map<ErrorHandlingStrategy, string[]> {
  const grouped = new Map<ErrorHandlingStrategy, string[]>();
  
  for (const s of strategies) {
    const existing = grouped.get(s.strategy) || [];
    existing.push(s.functionName || 'anonymous');
    grouped.set(s.strategy, existing);
  }
  
  return grouped;
}

/**
 * Create a human-readable description of the strategies
 */
function describeStrategies(grouped: Map<ErrorHandlingStrategy, string[]>): string {
  const descriptions: string[] = [];
  
  for (const [strategy, functions] of grouped) {
    descriptions.push(`${strategy} (${functions.length}: ${functions.slice(0, 3).join(', ')}${functions.length > 3 ? '...' : ''})`);
  }
  
  return descriptions.join(', ');
}

function createFinding(
  context: RuleContext,
  strategies: FunctionErrorStrategy[],
  uniqueStrategies: ErrorHandlingStrategy[]
): Finding {
  const grouped = groupStrategiesByType(strategies);
  const description = describeStrategies(grouped);
  
  return {
    id: context.generateId(),
    ruleId: 'inconsistent-error-handling',
    severity: context.config.severity ?? 'warning',
    confidence: 'medium',
    magnitude: {
      value: uniqueStrategies.length,
      threshold: 2,
      unit: 'different strategies',
      severityRatio: uniqueStrategies.length / 2
    },
    title: `Inconsistent error handling strategies in file`,
    message: `This file uses ${uniqueStrategies.length} different error handling strategies: ${description}. ` +
      `Inconsistent error handling makes the codebase harder to understand and can lead to missed errors. ` +
      `Consider standardizing on one approach.`,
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
        description: 'Choose one error handling strategy and apply it consistently',
        priority: 'high'
      },
      {
        description: 'Consider using Result objects for explicit error handling',
        priority: 'medium'
      },
      {
        description: 'Document the chosen error handling pattern for the team',
        priority: 'low'
      }
    ],
    metadata: {
      strategyCount: uniqueStrategies.length,
      strategies: uniqueStrategies,
      functionCount: strategies.length,
      groupedStrategies: Object.fromEntries(grouped)
    }
  };
}

export const inconsistentErrorHandlingRule: Rule = {
  id: 'inconsistent-error-handling',
  name: 'Inconsistent Error Handling',
  description: 'Detects mixed error handling strategies within a file',
  defaultSeverity: 'warning',
  defaultConfig: {
    enabled: true,
    options: {
      minFunctionCount: 2
    }
  },
  ratingMetadata: {
    category: 'architecture',
    baseWeight: 6,
    isCritical: false,
    defaultConfidence: 'medium',
    supportsMagnitude: true,
    diminishingReturnsThreshold: 1 // One finding per file is enough
  },
  
  check(context: RuleContext): RuleResult {
    const findings: Finding[] = [];
    const minFunctionCount = (context.config.options?.minFunctionCount as number) ?? 2;
    
    // Analyze all functions in the file
    const strategies = analyzeFileErrorHandling(context.sourceFile);
    
    // Need at least minFunctionCount functions to check for inconsistency
    if (strategies.length < minFunctionCount) {
      return { findings };
    }
    
    // Get unique strategies
    const uniqueStrategies = getUniqueStrategies(strategies);
    
    // Flag if more than one strategy is used
    if (uniqueStrategies.length > 1) {
      findings.push(createFinding(context, strategies, uniqueStrategies));
    }
    
    return { findings };
  }
};
