/**
 * max-params rule
 * 
 * Detects functions with too many parameters.
 */

import type { Rule, RuleContext, RuleResult } from '../types.js';
import type { Finding } from '../../findings/types.js';
import {
  getFunctions,
  getParamCount,
  getFunctionName,
  FunctionLikeNode
} from '../../utils/ast-helpers.js';

export const DEFAULT_MAX_PARAMS = 4;

export interface MaxParamsOptions {
  maxParams?: number;
}

function createFinding(
  node: FunctionLikeNode,
  context: RuleContext,
  paramCount: number,
  maxParams: number
): Finding {
  const name = getFunctionName(node);
  const startLine = node.getStartLineNumber();
  const endLine = node.getEndLineNumber();
  
  return {
    id: context.generateId(),
    ruleId: 'max-params',
    severity: context.config.severity ?? 'warning',
    confidence: 'high',
    magnitude: {
      value: paramCount,
      threshold: maxParams,
      unit: 'parameters',
      severityRatio: paramCount / maxParams
    },
    title: name
      ? `Function "${name}" has too many parameters (${paramCount})`
      : `Anonymous function has too many parameters (${paramCount})`,
    message: `Function has ${paramCount} parameters, which exceeds the maximum of ${maxParams}. Consider using an options object or restructuring the function signature.`,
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
        description: 'Group related parameters into an options object',
        priority: 'high'
      },
      {
        description: 'Consider if the function is doing too much and could be split',
        priority: 'medium'
      },
      {
        description: 'Use destructuring for cleaner parameter access',
        priority: 'low'
      }
    ],
    metadata: {
      paramCount,
      maxParams,
      exceeded: paramCount - maxParams
    }
  };
}

export const maxParamsRule: Rule = {
  id: 'max-params',
  name: 'Maximum Parameters',
  description: 'Detects functions with too many parameters',
  defaultSeverity: 'warning',
  defaultConfig: {
    enabled: true,
    options: {
      maxParams: DEFAULT_MAX_PARAMS
    }
  },
  ratingMetadata: {
    category: 'complexity',
    baseWeight: 5,
    isCritical: false,
    defaultConfidence: 'high',
    supportsMagnitude: true,
    diminishingReturnsThreshold: 3
  },
  
  check(context: RuleContext): RuleResult {
    const findings: Finding[] = [];
    const maxParams = (context.config.options?.maxParams as number) ?? DEFAULT_MAX_PARAMS;
    
    const functions = getFunctions(context.sourceFile);
    
    for (const func of functions) {
      const paramCount = getParamCount(func);
      
      if (paramCount > maxParams) {
        findings.push(createFinding(func, context, paramCount, maxParams));
      }
    }
    
    return { findings };
  }
};
