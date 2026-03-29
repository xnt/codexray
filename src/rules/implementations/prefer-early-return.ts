/**
 * prefer-early-return rule
 * 
 * Detects simple nested conditional structures that could be rewritten
 * more clearly with guard clauses. Also supports limited autofix for
 * safe transformations.
 */

import { Node, IfStatement, Statement, SourceFile, SyntaxKind } from 'ts-morph';
import type { Rule, RuleContext, RuleResult, AutoFixableRule, FixEdits } from '../types.js';
import type { Finding } from '../../findings/types.js';
import {
  getFunctions,
  getFunctionName,
  FunctionLikeNode,
  isEarlyReturn,
  getIfStatements
} from '../../utils/ast-helpers.js';
import type { Node as TsMorphNode } from 'ts-morph';

export interface PreferEarlyReturnOptions {
  /** Minimum nesting level to report */
  minNestingLevel?: number;
}

const DEFAULT_MIN_NESTING_LEVEL = 2;

/**
 * Pattern: if (condition) { return ... } else { ... }
 * Can be transformed to: if (!condition) { ... } return ...
 * Or: if (condition) { return ... } ... (remove else)
 */
interface InvertiblePattern {
  ifStatement: IfStatement;
  condition: string;
  thenReturns: boolean;
  elseBlock: Statement | undefined;
  isSafe: boolean;
}

/**
 * Check if an if statement matches the early return pattern
 */
function checkEarlyReturnPattern(ifStmt: IfStatement): InvertiblePattern | null {
  const thenStatement = ifStmt.getThenStatement();
  const elseStatement = ifStmt.getElseStatement();
  
  // Check if the then branch returns early
  const thenReturns = isEarlyReturn(thenStatement);
  
  // Pattern 1: if (cond) { return } else { ... }
  // This can be simplified to: if (!cond) { ... } (and return at end)
  if (thenReturns && elseStatement) {
    // Check if the condition can be safely negated
    const condition = ifStmt.getExpression();
    const conditionText = condition.getText();
    
    // Safe to transform if:
    // 1. No side effects in condition (we assume this for simplicity)
    // 2. The else block doesn't have complex control flow
    
    return {
      ifStatement: ifStmt,
      condition: conditionText,
      thenReturns: true,
      elseBlock: elseStatement,
      isSafe: true
    };
  }
  
  // Pattern 2: if (cond) { return } (no else)
  // This is already an early return pattern, but might be nested
  if (thenReturns && !elseStatement) {
    return {
      ifStatement: ifStmt,
      condition: ifStmt.getExpression().getText(),
      thenReturns: true,
      elseBlock: undefined,
      isSafe: false // No transformation needed
    };
  }
  
  return null;
}

/**
 * Find nested if statements that could use early returns
 */
function findNestedIfPatterns(func: FunctionLikeNode, minNestingLevel: number): InvertiblePattern[] {
  const patterns: InvertiblePattern[] = [];
  const ifStatements = getIfStatements(func);
  
  for (const ifStmt of ifStatements) {
    // Check nesting level
    let nestingLevel = 0;
    let current: TsMorphNode | undefined = ifStmt.getParent();
    
    while (current && current !== func) {
      if (Node.isIfStatement(current) || Node.isBlock(current)) {
        if (Node.isIfStatement(current)) {
          nestingLevel++;
        }
      }
      current = current.getParent();
    }
    
    if (nestingLevel >= minNestingLevel) {
      const pattern = checkEarlyReturnPattern(ifStmt);
      if (pattern && pattern.isSafe) {
        patterns.push(pattern);
      }
    }
  }
  
  return patterns;
}

function createFinding(
  node: FunctionLikeNode,
  context: RuleContext,
  pattern: InvertiblePattern,
  nestingLevel: number
): Finding {
  const name = getFunctionName(node);
  const startLine = pattern.ifStatement.getStartLineNumber();
  const endLine = pattern.ifStatement.getEndLineNumber();
  
  return {
    id: context.generateId(),
    ruleId: 'prefer-early-return',
    severity: context.config.severity ?? 'info',
    confidence: 'medium',
    magnitude: {
      value: nestingLevel,
      threshold: 2,
      unit: 'nesting level',
      severityRatio: nestingLevel / 2
    },
    title: name
      ? `Function "${name}" could use early return pattern`
      : `Anonymous function could use early return pattern`,
    message: `Nested conditional at depth ${nestingLevel} could be simplified using an early return (guard clause). This improves readability by reducing nesting.`,
    filePath: context.filePath,
    symbolName: name,
    range: {
      startLine,
      startColumn: pattern.ifStatement.getStart() - pattern.ifStatement.getStartLineNumber(),
      endLine,
      endColumn: pattern.ifStatement.getEnd() - pattern.ifStatement.getEndLineNumber()
    },
    suggestedActions: [
      {
        description: 'Invert the condition and use an early return',
        priority: 'high'
      },
      {
        description: 'Move the else block code outside the if statement',
        priority: 'medium'
      }
    ],
    fix: pattern.isSafe ? {
      isAutoFixable: true,
      fixId: 'invert-and-early-return',
      description: 'Invert condition and use early return'
    } : undefined,
    metadata: {
      nestingLevel,
      condition: pattern.condition
    }
  };
}

export const preferEarlyReturnRule: Rule & Partial<AutoFixableRule> = {
  id: 'prefer-early-return',
  name: 'Prefer Early Return',
  description: 'Detects nested conditionals that could be simplified with guard clauses',
  defaultSeverity: 'info',
  defaultConfig: {
    enabled: true,
    options: {
      minNestingLevel: DEFAULT_MIN_NESTING_LEVEL
    }
  },
  ratingMetadata: {
    category: 'style',
    baseWeight: 2,
    isCritical: false,
    defaultConfidence: 'medium',
    supportsMagnitude: true,
    diminishingReturnsThreshold: 5
  },
  
  check(context: RuleContext): RuleResult {
    const findings: Finding[] = [];
    const minNestingLevel = (context.config.options?.minNestingLevel as number) ?? DEFAULT_MIN_NESTING_LEVEL;
    
    const functions = getFunctions(context.sourceFile);
    
    for (const func of functions) {
      const patterns = findNestedIfPatterns(func, minNestingLevel);
      
      for (const pattern of patterns) {
        // Calculate nesting level for this pattern
        let nestingLevel = 0;
        let current: TsMorphNode | undefined = pattern.ifStatement.getParent();
        while (current && current !== func) {
          if (Node.isIfStatement(current)) {
            nestingLevel++;
          }
          current = current.getParent();
        }
        
        findings.push(createFinding(func, context, pattern, nestingLevel));
      }
    }
    
    return { findings };
  },
  
  canAutoFix(finding: Finding): boolean {
    return finding.fix?.isAutoFixable === true && 
           finding.fix?.fixId === 'invert-and-early-return';
  },
  
  generateFix(finding: Finding, sourceFile: SourceFile): FixEdits | null {
    // This is a simplified autofix - it only handles basic cases
    // A full implementation would need more sophisticated AST manipulation
    
    const startLine = finding.range.startLine;
    const ifStatements = sourceFile.getDescendantsOfKind(SyntaxKind.IfStatement);
    
    // Find the if statement at the reported location
    const targetIf = ifStatements.find(ifStmt => 
      ifStmt.getStartLineNumber() === startLine
    );
    
    if (!targetIf) {
      return null;
    }
    
    // For safety, only handle the simple case:
    // if (cond) { return X; } else { statements; }
    // -> if (!cond) { statements; } return X;
    
    const thenStatement = targetIf.getThenStatement();
    const elseStatement = targetIf.getElseStatement();
    
    if (!elseStatement) {
      return null;
    }
    
    // Get the condition
    const condition = targetIf.getExpression();
    const conditionText = condition.getText();
    
    // Check if we can negate the condition safely
    // For simplicity, we only handle simple comparisons
    const simpleNegations: Record<string, string> = {
      '===': '!==',
      '==': '!=',
      '!==': '===',
      '!=': '==',
      '>': '<=',
      '<': '>=',
      '>=': '<',
      '<=': '>'
    };
    
    // Check for simple binary expressions
    let negatedCondition: string;
    
    if (Node.isBinaryExpression(condition)) {
      const operator = condition.getOperatorToken().getText();
      const negatedOp = simpleNegations[operator];
      
      if (negatedOp) {
        const left = condition.getLeft().getText();
        const right = condition.getRight().getText();
        negatedCondition = `${left} ${negatedOp} ${right}`;
      } else {
        // Wrap in negation
        negatedCondition = `!(${conditionText})`;
      }
    } else {
      // Simple identifier or call - just negate
      negatedCondition = `!${conditionText}`;
    }
    
    // Get the return statement from then block
    let returnText: string;
    if (Node.isBlock(thenStatement)) {
      const statements = thenStatement.getStatements();
      if (statements.length === 1 && Node.isReturnStatement(statements[0])) {
        returnText = statements[0].getText();
      } else {
        return null; // Not a simple return
      }
    } else if (Node.isReturnStatement(thenStatement)) {
      returnText = thenStatement.getText();
    } else {
      return null; // Not a return statement
    }
    
    // Get the else block text
    let elseText: string;
    if (Node.isBlock(elseStatement)) {
      // Remove the outer braces and else keyword
      elseText = elseStatement.getText().slice(1, -1).trim();
    } else {
      elseText = elseStatement.getText();
    }
    
    // Generate the new code
    const newText = `if (${negatedCondition}) {\n    ${elseText}\n  }\n  ${returnText}`;
    
    return {
      edits: [{
        start: targetIf.getStart(),
        end: targetIf.getEnd(),
        newText
      }],
      description: 'Invert condition and use early return'
    };
  }
};

// Type guard to check if a rule is AutoFixableRule
export function isAutoFixable(rule: Rule): rule is AutoFixableRule {
  return 'canAutoFix' in rule && 'generateFix' in rule;
}
