/**
 * Error handling detection utilities for Codexray
 * 
 * Helpers for detecting error handling patterns in TypeScript code.
 */

import { Node, SourceFile, ObjectLiteralExpression } from 'ts-morph';

export type ErrorHandlingStrategy = 
  | 'throw'
  | 'null-return'
  | 'undefined-return'
  | 'result-object'
  | 'fallback-in-catch'
  | 'unknown';

export interface FunctionErrorStrategy {
  functionName: string | undefined;
  strategy: ErrorHandlingStrategy;
  evidence: string[];
}

/**
 * Result object property names that indicate a result pattern
 */
const RESULT_OBJECT_INDICATORS = ['ok', 'error', 'success', 'message', 'status', 'data', 'result'];

/**
 * Detect error handling strategy for a function-like node
 */
export function detectErrorHandlingStrategy(node: Node): FunctionErrorStrategy {
  const evidence: string[] = [];
  let hasThrow = false;
  let hasNullReturn = false;
  let hasUndefinedReturn = false;
  let hasResultObjectReturn = false;
  let hasFallbackInCatch = false;
  
  // Get function name if available
  const functionName = getFunctionName(node);
  
  // Scan all descendants for error handling patterns
  node.forEachDescendant(descendant => {
    // Check for throw statements
    if (Node.isThrowStatement(descendant)) {
      hasThrow = true;
      evidence.push('throw statement');
    }
    
    // Check for return statements
    if (Node.isReturnStatement(descendant)) {
      const expression = descendant.getExpression();
      
      if (expression) {
        // Check for null return
        if (Node.isNullLiteral(expression)) {
          hasNullReturn = true;
          evidence.push('return null');
        }
        // Check for undefined return
        else if (Node.isIdentifier(expression) && expression.getText() === 'undefined') {
          hasUndefinedReturn = true;
          evidence.push('return undefined');
        }
        // Check for result object pattern
        else if (Node.isObjectLiteralExpression(expression)) {
          if (isResultObject(expression)) {
            hasResultObjectReturn = true;
            evidence.push('return result object');
          }
        }
      }
    }
    
    // Check for try-catch with fallback
    if (Node.isTryStatement(descendant)) {
      const catchClause = descendant.getCatchClause();
      if (catchClause) {
        // Check if catch block returns a value
        const catchBlock = catchClause.getBlock();
        if (catchBlock) {
          catchBlock.forEachDescendant(child => {
            if (Node.isReturnStatement(child) && child.getExpression()) {
              hasFallbackInCatch = true;
              evidence.push('catch with return');
            }
          });
        }
      }
    }
  });
  
  // Determine primary strategy
  const strategy = determineStrategy({
    hasThrow,
    hasNullReturn,
    hasUndefinedReturn,
    hasResultObjectReturn,
    hasFallbackInCatch
  });
  
  return {
    functionName,
    strategy,
    evidence
  };
}

/**
 * Check if an object literal looks like a result object
 */
function isResultObject(obj: ObjectLiteralExpression): boolean {
  const properties = obj.getProperties();
  
  for (const prop of properties) {
    if (Node.isPropertyAssignment(prop)) {
      const name = prop.getName();
      if (RESULT_OBJECT_INDICATORS.includes(name)) {
        return true;
      }
    }
  }
  
  return false;
}

/**
 * Determine the primary strategy based on detected patterns
 */
function determineStrategy(detected: {
  hasThrow: boolean;
  hasNullReturn: boolean;
  hasUndefinedReturn: boolean;
  hasResultObjectReturn: boolean;
  hasFallbackInCatch: boolean;
}): ErrorHandlingStrategy {
  // Priority order for determining primary strategy
  if (detected.hasResultObjectReturn) return 'result-object';
  if (detected.hasFallbackInCatch) return 'fallback-in-catch';
  if (detected.hasThrow) return 'throw';
  if (detected.hasNullReturn) return 'null-return';
  if (detected.hasUndefinedReturn) return 'undefined-return';
  
  return 'unknown';
}

/**
 * Get function name from a function-like node
 */
function getFunctionName(node: Node): string | undefined {
  if (Node.isFunctionDeclaration(node)) {
    return node.getName();
  }
  if (Node.isMethodDeclaration(node)) {
    return node.getName();
  }
  if (Node.isConstructorDeclaration(node)) {
    return 'constructor';
  }
  if (Node.isArrowFunction(node) || Node.isFunctionExpression(node)) {
    const parent = node.getParent();
    if (Node.isVariableDeclaration(parent)) {
      return parent.getName();
    }
  }
  return undefined;
}

/**
 * Analyze all functions in a source file for error handling strategies
 */
export function analyzeFileErrorHandling(sourceFile: SourceFile): FunctionErrorStrategy[] {
  const strategies: FunctionErrorStrategy[] = [];
  
  sourceFile.forEachDescendant(node => {
    if (
      Node.isFunctionDeclaration(node) ||
      Node.isMethodDeclaration(node) ||
      Node.isArrowFunction(node) ||
      Node.isFunctionExpression(node) ||
      Node.isConstructorDeclaration(node)
    ) {
      // Only analyze functions with bodies
      if (node.getBody()) {
        const result = detectErrorHandlingStrategy(node);
        // Only include if we found some strategy
        if (result.strategy !== 'unknown') {
          strategies.push(result);
        }
      }
    }
  });
  
  return strategies;
}

/**
 * Get unique strategies from a list
 */
export function getUniqueStrategies(strategies: FunctionErrorStrategy[]): ErrorHandlingStrategy[] {
  const unique = new Set<ErrorHandlingStrategy>();
  for (const s of strategies) {
    unique.add(s.strategy);
  }
  return Array.from(unique);
}
