/**
 * Scoring and analysis helpers for heuristic-based rules
 * 
 * Utilities for analyzing code patterns and computing scores.
 */

import { Node, SourceFile, CallExpression, SwitchStatement, 
  NewExpression, PropertyAssignment, ObjectLiteralExpression,
  CaseClause } from 'ts-morph';

/**
 * Orchestration verbs that suggest high-level coordination
 */
const ORCHESTRATION_VERBS = [
  'process', 'handle', 'run', 'execute', 'build', 'create', 
  'sync', 'orchestrate', 'manage', 'coordinate', 'dispatch'
];

/**
 * Type-like discriminant names
 */
const TYPE_DISCRIMINANTS = [
  'type', 'kind', 'status', 'mode', 'provider', 'variant', 'category', 'action'
];

/**
 * Analyze a function for high-level orchestration signals
 */
export function getHighLevelSignals(node: Node): { score: number; signals: string[] } {
  const signals: string[] = [];
  let score = 0;
  
  // Count call expressions to non-trivial identifiers
  const callExpressions = getCallExpressions(node);
  if (callExpressions.length >= 2) {
    score += 1;
    signals.push('2+ call expressions');
  }
  
  // Check for branching (if/switch)
  const hasBranching = hasBranchingStatements(node);
  if (hasBranching) {
    score += 1;
    signals.push('branching statements');
  }
  
  // Check function name for orchestration verbs
  const functionName = getFunctionName(node);
  if (functionName && ORCHESTRATION_VERBS.some(verb => 
    functionName.toLowerCase().includes(verb)
  )) {
    score += 1;
    signals.push('orchestration verb in name');
  }
  
  return { score, signals };
}

/**
 * Analyze a function for low-level implementation signals
 */
export function getLowLevelSignals(node: Node): { score: number; signals: string[] } {
  const signals: string[] = [];
  let score = 0;
  
  // Check for loops
  const hasLoops = hasLoopStatements(node);
  if (hasLoops) {
    score += 1;
    signals.push('loop statements');
  }
  
  // Check for new expressions
  const newExpressions = getNewExpressions(node);
  if (newExpressions.length > 0) {
    score += 1;
    signals.push('new expressions');
  }
  
  // Count property assignments
  const propertyAssignments = getPropertyAssignments(node);
  if (propertyAssignments.length >= 3) {
    score += 1;
    signals.push('3+ property assignments');
  }
  
  // Check for large object literals
  const largeObjectLiterals = getLargeObjectLiterals(node);
  if (largeObjectLiterals.length > 0) {
    score += 1;
    signals.push('large object literals');
  }
  
  // Check for string-heavy formatting
  const hasStringFormatting = hasHeavyStringFormatting(node);
  if (hasStringFormatting) {
    score += 1;
    signals.push('string formatting');
  }
  
  return { score, signals };
}

/**
 * Get all call expressions in a node
 */
function getCallExpressions(node: Node): CallExpression[] {
  const calls: CallExpression[] = [];
  node.forEachDescendant(child => {
    if (Node.isCallExpression(child)) {
      calls.push(child);
    }
  });
  return calls;
}

/**
 * Check if node has branching statements (if/switch)
 */
function hasBranchingStatements(node: Node): boolean {
  let found = false;
  node.forEachDescendant(child => {
    if (Node.isIfStatement(child) || Node.isSwitchStatement(child)) {
      found = true;
    }
  });
  return found;
}

/**
 * Check if node has loop statements
 */
function hasLoopStatements(node: Node): boolean {
  let found = false;
  node.forEachDescendant(child => {
    if (
      Node.isForStatement(child) ||
      Node.isForInStatement(child) ||
      Node.isForOfStatement(child) ||
      Node.isWhileStatement(child) ||
      Node.isDoStatement(child)
    ) {
      found = true;
    }
  });
  return found;
}

/**
 * Get all new expressions in a node
 */
function getNewExpressions(node: Node): NewExpression[] {
  const news: NewExpression[] = [];
  node.forEachDescendant(child => {
    if (Node.isNewExpression(child)) {
      news.push(child);
    }
  });
  return news;
}

/**
 * Get property assignments in a node
 */
function getPropertyAssignments(node: Node): PropertyAssignment[] {
  const assignments: PropertyAssignment[] = [];
  node.forEachDescendant(child => {
    if (Node.isPropertyAssignment(child)) {
      assignments.push(child);
    }
  });
  return assignments;
}

/**
 * Get object literals with 5+ properties
 */
function getLargeObjectLiterals(node: Node): ObjectLiteralExpression[] {
  const literals: ObjectLiteralExpression[] = [];
  node.forEachDescendant(child => {
    if (Node.isObjectLiteralExpression(child)) {
      if (child.getProperties().length >= 5) {
        literals.push(child);
      }
    }
  });
  return literals;
}

/**
 * Check for heavy string formatting (templates, concatenation)
 */
function hasHeavyStringFormatting(node: Node): boolean {
  let templateCount = 0;
  let concatCount = 0;
  
  node.forEachDescendant(child => {
    if (Node.isTemplateExpression(child)) {
      templateCount++;
    }
    if (Node.isBinaryExpression(child)) {
      const op = child.getOperatorToken().getText();
      if (op === '+') {
        // Check if either side is a string
        const left = child.getLeft();
        const right = child.getRight();
        if (Node.isStringLiteral(left) || Node.isStringLiteral(right) ||
            Node.isTemplateExpression(left) || Node.isTemplateExpression(right)) {
          concatCount++;
        }
      }
    }
  });
  
  return templateCount >= 2 || concatCount >= 2;
}

/**
 * Get function name from a node
 */
function getFunctionName(node: Node): string | undefined {
  if (Node.isFunctionDeclaration(node)) {
    return node.getName();
  }
  if (Node.isMethodDeclaration(node)) {
    return node.getName();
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
 * Analyze switch statement for polymorphism signals
 */
export function analyzeSwitchPolymorphism(switchStmt: SwitchStatement): {
  discriminantName: string;
  caseCount: number;
  structuralSimilarity: number;
  repeatedAssignmentTarget: string | undefined;
} {
  const discriminant = switchStmt.getExpression();
  const discriminantText = discriminant.getText();
  // Get the property name if it's a property access, otherwise use full text
  const discriminantName = discriminantText.includes('.') 
    ? discriminantText.split('.').pop()?.toLowerCase() ?? discriminantText.toLowerCase()
    : discriminantText.toLowerCase();
  
  // Get case clauses
  const caseClauses = switchStmt.getCaseBlock().getClauses();
  const caseCount = caseClauses.filter(c => Node.isCaseClause(c)).length;
  
  // Analyze structural similarity
  const caseStatements = caseClauses
    .filter((c): c is CaseClause => Node.isCaseClause(c))
    .map(c => c.getStatements());
  
  // Check for similar statement counts
  const statementCounts = caseStatements.map(stmts => stmts.length);
  const avgCount = statementCounts.length > 0 
    ? statementCounts.reduce((a, b) => a + b, 0) / statementCounts.length 
    : 0;
  const withinRange = statementCounts.filter(c => Math.abs(c - avgCount) <= 1).length;
  const structuralSimilarity = statementCounts.length > 0 ? withinRange / statementCounts.length : 0;
  
  // Check for repeated assignment targets
  const assignmentTargets = new Map<string, number>();
  caseClauses.filter(Node.isCaseClause).forEach(caseClause => {
    caseClause.forEachDescendant(child => {
      if (Node.isBinaryExpression(child) && child.getOperatorToken().getText() === '=') {
        const left = child.getLeft().getText();
        assignmentTargets.set(left, (assignmentTargets.get(left) || 0) + 1);
      }
    });
  });
  
  const repeatedTarget = Array.from(assignmentTargets.entries())
    .find(([_, count]) => count >= 2);
  
  return {
    discriminantName,
    caseCount,
    structuralSimilarity,
    repeatedAssignmentTarget: repeatedTarget?.[0]
  };
}

/**
 * Check if discriminant name suggests type dispatch
 */
export function isTypeLikeDiscriminant(name: string | undefined): boolean {
  if (!name) return false;
  const lowerName = name.toLowerCase();
  return TYPE_DISCRIMINANTS.some(d => lowerName.includes(d));
}

/**
 * Analyze a source file for god module signals
 */
export function analyzeGodModuleSignals(sourceFile: SourceFile): {
  lineCount: number;
  exportCount: number;
  functionCount: number;
  methodCount: number;
  classCount: number;
  importAreaCount: number;
  topLevelStatementCount: number;
  score: number;
} {
  const lineCount = sourceFile.getEndLineNumber();
  
  // Count exports
  const exportedDeclarations = sourceFile.getExportedDeclarations();
  const exportCount = Array.from(exportedDeclarations.values())
    .reduce((sum, decls) => sum + decls.length, 0);
  
  // Count functions, methods, classes
  let functionCount = 0;
  let methodCount = 0;
  let classCount = 0;
  
  sourceFile.forEachDescendant(node => {
    if (Node.isFunctionDeclaration(node)) functionCount++;
    if (Node.isMethodDeclaration(node)) methodCount++;
    if (Node.isClassDeclaration(node)) classCount++;
  });
  
  // Count import areas (distinct modules/packages)
  const imports = sourceFile.getImportDeclarations();
  const importAreas = new Set<string>();
  imports.forEach(imp => {
    const module = imp.getModuleSpecifierValue();
    // Extract package name (first part before '/')
    const area = module.split('/')[0];
    importAreas.add(area);
  });
  const importAreaCount = importAreas.size;
  
  // Count top-level statements (roughly)
  const topLevelStatementCount = sourceFile.getStatements().length;
  
  // Calculate score
  let score = 0;
  
  if (lineCount > 300) score += 1;
  if (lineCount > 600) score += 1; // +2 total for >600
  
  if (exportCount > 8) score += 1;
  if (exportCount > 15) score += 1; // +2 total for >15
  
  if (functionCount + methodCount > 10) score += 1;
  if (classCount > 2) score += 1;
  if (topLevelStatementCount > 20) score += 1;
  if (importAreaCount > 8) score += 1;
  
  return {
    lineCount,
    exportCount,
    functionCount,
    methodCount,
    classCount,
    importAreaCount,
    topLevelStatementCount,
    score
  };
}