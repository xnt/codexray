/**
 * no-deep-nesting rule
 * 
 * Detects functions whose nesting depth exceeds a threshold.
 */

import type { Rule, RuleContext, RuleResult } from '../types.js';
import type { Finding } from '../../findings/types.js';
import {
  getFunctions,
  getNestingDepth,
  getFunctionName,
  FunctionLikeNode
} from '../../utils/ast-helpers.js';

export const DEFAULT_MAX_DEPTH = 4;

export interface NoDeepNestingOptions {
  maxDepth?: number;
}

function createFinding(
  node: FunctionLikeNode,
  context: RuleContext,
  nestingDepth: number,
  maxDepth: number
): Finding {
  const name = getFunctionName(node);
  const startLine = node.getStartLineNumber();
  const endLine = node.getEndLineNumber();
  
  return {
    id: context.generateId(),
    ruleId: 'no-deep-nesting',
    severity: context.config.severity ?? 'warning',
    confidence: 'high',
    magnitude: {
      value: nestingDepth,
      threshold: maxDepth,
      unit: 'nesting levels',
      severityRatio: nestingDepth / maxDepth
    },
    title: name
      ? `Function "${name}" has deep nesting (depth: ${nestingDepth})`
      : `Anonymous function has deep nesting (depth: ${nestingDepth})`,
    message: `Function has nesting depth of ${nestingDepth}, which exceeds the maximum of ${maxDepth}. Deep nesting makes code harder to read and maintain. Consider using early returns, extracting methods, or guard clauses.`,
    filePath: context.filePath,
    symbolName: name,
    range: {
      startLine,
      startColumn: node.getStart() - node.getStartLineNumber(),
      endLine,
      endColumn: node.getEnd() - node.getEndLineNumber()
    },
    suggestedActions: [
      {
        description: 'Use early returns to reduce nesting',
        priority: 'high'
      },
      {
        description: 'Extract nested logic into separate helper functions',
        priority: 'high'
      },
      {
        description: 'Consider using guard clauses at the start of the function',
        priority: 'medium'
      }
    ],
    metadata: {
      nestingDepth,
      maxDepth,
      exceeded: nestingDepth - maxDepth
    }
  };
}

export const noDeepNestingRule: Rule = {
  id: 'no-deep-nesting',
  name: 'No Deep Nesting',
  description: 'Detects functions whose nesting depth exceeds a threshold',
  defaultSeverity: 'warning',
  defaultConfig: {
    enabled: true,
    options: {
      maxDepth: DEFAULT_MAX_DEPTH
    }
  },
  ratingMetadata: {
    category: 'complexity',
    baseWeight: 7,
    isCritical: false,
    defaultConfidence: 'high',
    supportsMagnitude: true,
    diminishingReturnsThreshold: 3
  },
  
  check(context: RuleContext): RuleResult {
    const findings: Finding[] = [];
    const maxDepth = (context.config.options?.maxDepth as number) ?? DEFAULT_MAX_DEPTH;
    
    const functions = getFunctions(context.sourceFile);
    
    for (const func of functions) {
      const nestingDepth = getNestingDepth(func);
      
      if (nestingDepth > maxDepth) {
        findings.push(createFinding(func, context, nestingDepth, maxDepth));
      }
    }
    
    return { findings };
  }
};
