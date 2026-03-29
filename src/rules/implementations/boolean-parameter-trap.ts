/**
 * boolean-parameter-trap rule
 * 
 * Detects boolean parameters that make call sites ambiguous.
 * 
 * Example:
 *   createUser('john', true)  // What does true mean?
 *   createUser('john', false) // Unclear at call site
 */

import { Node, ParameterDeclaration } from 'ts-morph';
import type { Rule, RuleContext, RuleResult } from '../types.js';
import type { Finding } from '../../findings/types.js';
import { getFunctions, getFunctionName, FunctionLikeNode } from '../../utils/ast-helpers.js';

export interface BooleanParameterTrapOptions {
  /** Minimum position for flagging (0-indexed). Default: 0 */
  minPosition?: number;
}

/**
 * Check if a parameter is a boolean type
 */
function isBooleanParameter(param: ParameterDeclaration): boolean {
  const type = param.getType();
  return type.isBoolean() || type.isBooleanLiteral();
}

/**
 * Check if parameter has a boolean default value
 */
function hasBooleanDefaultValue(param: ParameterDeclaration): boolean {
  const initializer = param.getInitializer();
  if (!initializer) return false;
  
  return Node.isTrueLiteral(initializer) || Node.isNullLiteral(initializer) ||
         (Node.isIdentifier(initializer) && initializer.getText() === 'false');
}

/**
 * Get the position of a parameter (0-indexed)
 */
function getParameterPosition(param: ParameterDeclaration): number {
  const parent = param.getParent();
  if (
    Node.isFunctionDeclaration(parent) ||
    Node.isMethodDeclaration(parent) ||
    Node.isArrowFunction(parent) ||
    Node.isFunctionExpression(parent) ||
    Node.isConstructorDeclaration(parent)
  ) {
    return parent.getParameters().indexOf(param);
  }
  return -1;
}

/**
 * Get parameter name
 */
function getParameterName(param: ParameterDeclaration): string {
  return param.getName();
}

/**
 * Check if parameter name suggests it's a flag (common patterns)
 */
function isFlagLikeName(name: string): boolean {
  const flagPatterns = [
    /^(is|has|should|can|will|must|allow|enable|disable|use|skip|force|strict)/i,
    /^(with|without|include|exclude)/i,
    /Flag$/i,
    /Enabled$/i,
  ];
  
  return flagPatterns.some(pattern => pattern.test(name));
}

function createFinding(
  func: FunctionLikeNode,
  param: ParameterDeclaration,
  context: RuleContext,
  position: number
): Finding {
  const functionName = getFunctionName(func);
  const paramName = getParameterName(param);
  const isFlagName = isFlagLikeName(paramName);
  
  const startLine = param.getStartLineNumber();
  
  return {
    id: context.generateId(),
    ruleId: 'boolean-parameter-trap',
    severity: context.config.severity ?? 'warning',
    confidence: 'high',
    title: functionName
      ? `Boolean parameter "${paramName}" in function "${functionName}" creates ambiguous call sites`
      : `Boolean parameter "${paramName}" creates ambiguous call sites`,
    message: `Boolean parameter at position ${position} makes call sites unclear. ` +
      `Callers must remember the parameter order and meaning. ` +
      `Consider using an options object or splitting into separate functions.`,
    filePath: context.filePath,
    symbolName: functionName ? `${functionName}.${paramName}` : paramName,
    range: {
      startLine,
      startColumn: param.getStart() - param.getStartLineNumber(),
      endLine: param.getEndLineNumber(),
      endColumn: param.getEnd() - param.getEndLineNumber()
    },
    suggestedActions: [
      {
        description: 'Replace with an options object for named parameters',
        priority: 'high'
      },
      {
        description: 'Split into two functions (e.g., createUser and createAdminUser)',
        priority: 'medium'
      },
      {
        description: 'Use an enum instead of boolean for clarity',
        priority: 'medium'
      }
    ],
    metadata: {
      parameterName: paramName,
      position,
      isFlagLikeName: isFlagName,
      functionName
    }
  };
}

export const booleanParameterTrapRule: Rule = {
  id: 'boolean-parameter-trap',
  name: 'Boolean Parameter Trap',
  description: 'Detects boolean parameters that create ambiguous call sites',
  defaultSeverity: 'warning',
  defaultConfig: {
    enabled: true,
    options: {
      minPosition: 0
    }
  },
  ratingMetadata: {
    category: 'maintainability',
    baseWeight: 5,
    isCritical: false,
    defaultConfidence: 'high',
    supportsMagnitude: false,
    diminishingReturnsThreshold: 3
  },
  
  check(context: RuleContext): RuleResult {
    const findings: Finding[] = [];
    const minPosition = (context.config.options?.minPosition as number) ?? 0;
    
    const functions = getFunctions(context.sourceFile);
    
    for (const func of functions) {
      const params = func.getParameters();
      
      for (const param of params) {
        const position = getParameterPosition(param);
        
        // Skip if position is before minimum
        if (position < minPosition) continue;
        
        // Check if it's a boolean parameter
        if (isBooleanParameter(param) || hasBooleanDefaultValue(param)) {
          findings.push(createFinding(func, param, context, position));
        }
      }
    }
    
    return { findings };
  }
};
