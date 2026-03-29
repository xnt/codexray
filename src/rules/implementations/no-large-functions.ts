/**
 * no-large-functions rule
 * 
 * Detects functions that exceed a configurable line threshold.
 */

import type { Rule, RuleContext, RuleResult } from '../types.js';
import type { Finding } from '../../findings/types.js';
import {
  getFunctions,
  getFunctionLineCount,
  getFunctionName,
  FunctionLikeNode
} from '../../utils/ast-helpers.js';

export const DEFAULT_MAX_LINES = 50;

export interface NoLargeFunctionsOptions {
  maxLines?: number;
}

function createFinding(
  node: FunctionLikeNode,
  context: RuleContext,
  lineCount: number,
  maxLines: number
): Finding {
  const name = getFunctionName(node);
  const startLine = node.getStartLineNumber();
  const endLine = node.getEndLineNumber();
  const exceeded = lineCount - maxLines;
  
  return {
    id: context.generateId(),
    ruleId: 'no-large-functions',
    severity: context.config.severity ?? 'warning',
    confidence: 'high',
    magnitude: {
      value: lineCount,
      threshold: maxLines,
      unit: 'lines',
      severityRatio: lineCount / maxLines
    },
    title: name
      ? `Function "${name}" is too large (${lineCount} lines)`
      : `Anonymous function is too large (${lineCount} lines)`,
    message: `Function has ${lineCount} lines, which exceeds the maximum of ${maxLines} lines. Consider breaking it into smaller functions for better readability and maintainability.`,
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
        description: 'Extract parts of this function into smaller helper functions',
        priority: 'high'
      },
      {
        description: 'Consider if the function has multiple responsibilities that could be separated',
        priority: 'medium'
      }
    ],
    metadata: {
      lineCount,
      maxLines,
      exceeded
    }
  };
}

export const noLargeFunctionsRule: Rule = {
  id: 'no-large-functions',
  name: 'No Large Functions',
  description: 'Detects functions that exceed a configurable line threshold',
  defaultSeverity: 'warning',
  defaultConfig: {
    enabled: true,
    options: {
      maxLines: DEFAULT_MAX_LINES
    }
  },
  ratingMetadata: {
    category: 'complexity',
    baseWeight: 6,
    isCritical: false,
    defaultConfidence: 'high',
    supportsMagnitude: true,
    diminishingReturnsThreshold: 3
  },
  
  check(context: RuleContext): RuleResult {
    const findings: Finding[] = [];
    const maxLines = (context.config.options?.maxLines as number) ?? DEFAULT_MAX_LINES;
    
    const functions = getFunctions(context.sourceFile);
    
    for (const func of functions) {
      const lineCount = getFunctionLineCount(func);
      
      if (lineCount > maxLines) {
        findings.push(createFinding(func, context, lineCount, maxLines));
      }
    }
    
    return { findings };
  }
};
