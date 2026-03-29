/**
 * AST helper utilities for Codexray
 * 
 * Common operations for working with ts-morph AST nodes.
 */

import {
  Node,
  SourceFile,
  FunctionDeclaration,
  MethodDeclaration,
  ArrowFunction,
  FunctionExpression,
  ConstructorDeclaration,
  GetAccessorDeclaration,
  SetAccessorDeclaration,
  IfStatement,
  Block,
  Statement,
  ReturnStatement,
  Expression
} from 'ts-morph';

/**
 * All function-like node types
 */
export type FunctionLikeNode =
  | FunctionDeclaration
  | MethodDeclaration
  | ArrowFunction
  | FunctionExpression
  | ConstructorDeclaration
  | GetAccessorDeclaration
  | SetAccessorDeclaration;

/**
 * Get the name of a function-like node
 */
export function getFunctionName(node: FunctionLikeNode): string | undefined {
  if (Node.isFunctionDeclaration(node)) {
    return node.getName();
  }
  if (Node.isMethodDeclaration(node)) {
    return node.getName();
  }
  if (Node.isConstructorDeclaration(node)) {
    return 'constructor';
  }
  if (Node.isGetAccessorDeclaration(node)) {
    return `get ${node.getName()}`;
  }
  if (Node.isSetAccessorDeclaration(node)) {
    return `set ${node.getName()}`;
  }
  if (Node.isArrowFunction(node) || Node.isFunctionExpression(node)) {
    // Try to find the variable it's assigned to
    const parent = node.getParent();
    if (Node.isVariableDeclaration(parent)) {
      return parent.getName();
    }
  }
  return undefined;
}

/**
 * Get the line count of a function body
 */
export function getFunctionLineCount(node: FunctionLikeNode): number {
  const body = node.getBody();
  if (!body) return 0;
  
  const startLine = body.getStartLineNumber();
  const endLine = body.getEndLineNumber();
  
  return endLine - startLine + 1;
}

/**
 * Get the number of parameters for a function
 */
export function getParamCount(node: FunctionLikeNode): number {
  return node.getParameters().length;
}

/**
 * Calculate the maximum nesting depth within a function
 */
export function getNestingDepth(node: FunctionLikeNode): number {
  const body = node.getBody();
  if (!body) return 0;
  
  let maxDepth = 0;
  
  function visit(n: Node, currentDepth: number): void {
    // Increment depth for control flow statements
    if (
      Node.isIfStatement(n) ||
      Node.isForStatement(n) ||
      Node.isForInStatement(n) ||
      Node.isForOfStatement(n) ||
      Node.isWhileStatement(n) ||
      Node.isDoStatement(n) ||
      Node.isSwitchStatement(n) ||
      Node.isTryStatement(n) ||
      Node.isCatchClause(n) ||
      Node.isBlock(n)
    ) {
      // Don't count the function body block as nesting
      if (!Node.isBlock(n) || n !== body) {
        currentDepth++;
        maxDepth = Math.max(maxDepth, currentDepth);
      }
    }
    
    n.forEachChild(child => visit(child, currentDepth));
  }
  
  visit(body, 0);
  return maxDepth;
}

/**
 * Get all function-like nodes in a source file
 */
export function getFunctions(sourceFile: SourceFile): FunctionLikeNode[] {
  const functions: FunctionLikeNode[] = [];
  
  sourceFile.forEachDescendant(node => {
    if (
      Node.isFunctionDeclaration(node) ||
      Node.isMethodDeclaration(node) ||
      Node.isArrowFunction(node) ||
      Node.isFunctionExpression(node) ||
      Node.isConstructorDeclaration(node) ||
      Node.isGetAccessorDeclaration(node) ||
      Node.isSetAccessorDeclaration(node)
    ) {
      functions.push(node);
    }
  });
  
  return functions;
}

/**
 * Check if a statement is a return statement
 */
export function isReturnStatement(node: Node): node is ReturnStatement {
  return Node.isReturnStatement(node);
}

/**
 * Check if a node is a block
 */
export function isBlock(node: Node): node is Block {
  return Node.isBlock(node);
}

/**
 * Get the source range for a node
 */
export function getNodeRange(node: Node): { startLine: number; startColumn: number; endLine: number; endColumn: number } {
  const start = node.getStartLineNumber();
  const end = node.getEndLineNumber();
  const startCol = node.getStart() - node.getStartLineNumber();
  const endCol = node.getEnd() - node.getEndLineNumber();
  
  return {
    startLine: start,
    startColumn: startCol,
    endLine: end,
    endColumn: endCol
  };
}

/**
 * Check if an if statement has an else clause
 */
export function hasElseClause(ifStmt: IfStatement): boolean {
  return ifStmt.getElseStatement() !== undefined;
}

/**
 * Get the condition expression from an if statement
 */
export function getIfCondition(ifStmt: IfStatement): Expression | undefined {
  return ifStmt.getExpression();
}

/**
 * Check if a statement is an early return pattern
 * (i.e., returns a value or returns early in a condition)
 */
export function isEarlyReturn(statement: Statement): boolean {
  if (Node.isReturnStatement(statement)) {
    return true;
  }
  
  if (Node.isBlock(statement)) {
    const statements = statement.getStatements();
    if (statements.length > 0) {
      const lastStatement = statements[statements.length - 1];
      return Node.isReturnStatement(lastStatement);
    }
  }
  
  return false;
}

/**
 * Negate a binary expression's operator
 */
const NEGATED_OPERATORS: Record<string, string> = {
  '===': '!==',
  '==': '!=',
  '!==': '===',
  '!=': '==',
  '>': '<=',
  '<': '>=',
  '>=': '<',
  '<=': '>'
};

/**
 * Get the negated form of an operator
 */
export function negateOperator(operator: string): string | undefined {
  return NEGATED_OPERATORS[operator];
}

/**
 * Check if an expression is a simple binary comparison
 */
export function isSimpleBinaryComparison(expr: Expression): boolean {
  if (!Node.isBinaryExpression(expr)) return false;
  
  const operator = expr.getOperatorToken().getText();
  return operator in NEGATED_OPERATORS;
}

/**
 * Get all if statements in a function
 */
export function getIfStatements(node: FunctionLikeNode): IfStatement[] {
  const ifStatements: IfStatement[] = [];
  
  node.forEachDescendant(child => {
    if (Node.isIfStatement(child)) {
      ifStatements.push(child);
    }
  });
  
  return ifStatements;
}

/**
 * Check if a block contains only a return statement
 */
export function isSimpleReturnBlock(block: Block): boolean {
  const statements = block.getStatements();
  return statements.length === 1 && Node.isReturnStatement(statements[0]);
}

/**
 * Get text content of a node for display
 */
export function getNodeText(node: Node, maxLength: number = 50): string {
  const text = node.getText().replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}
