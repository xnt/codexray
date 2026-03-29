/**
 * SymbolIndex — the read-only query façade for the symbol graph.
 *
 * Construction:
 *   1. Discover symbols from each SourceFile via discoverFileSymbols()
 *   2. Resolve intra-file call edges via resolveIntraFileCalls()
 *   3. Freeze the graph and expose the ISymbolIndex interface
 *
 * This keeps ts-morph traversal in one place and gives consumers
 * (planner, rules) a clean, dependency-free API.
 */

import type { SourceFile } from 'ts-morph';
import { SyntaxKind, Node } from 'ts-morph';
import type { SymbolInfo, ISymbolIndex } from './types.js';
import { SymbolGraph } from './graph.js';
import { discoverFileSymbols } from './discovery.js';

// ---------------------------------------------------------------------------
// Intra-file call resolution
// ---------------------------------------------------------------------------

/**
 * For each function/method body in a file, find call expressions whose
 * target name matches another symbol in the same file.
 *
 * This is name-based (not type-checker) resolution — good enough for
 * same-file local calls in v1.
 */
function resolveIntraFileCalls(
  sourceFile: SourceFile,
  symbols: SymbolInfo[],
  graph: SymbolGraph,
): void {
  // Build a name → symbol-id lookup for this file's callable symbols
  const callableByName = new Map<string, string>();
  for (const sym of symbols) {
    if (sym.kind === 'class') continue; // class names aren't callees in this sense
    callableByName.set(sym.name, sym.id);
    // Also register qualified name for method calls (e.g. "this.foo" → "Cls.foo")
    if (sym.qualifiedName !== sym.name) {
      callableByName.set(sym.qualifiedName, sym.id);
    }
  }

  // Walk each symbol's AST subtree looking for call expressions
  for (const callerSym of symbols) {
    if (callerSym.kind === 'class') continue; // we look at methods, not the class node itself

    // Find the AST node for this symbol by matching line range
    const callerNodes = findNodesInRange(sourceFile, callerSym);
    for (const callerNode of callerNodes) {
      const calls = callerNode.getDescendantsOfKind(SyntaxKind.CallExpression);
      for (const call of calls) {
        const expr = call.getExpression();
        const calleeName = extractCalleeName(expr);
        if (!calleeName) continue;

        const calleeId = callableByName.get(calleeName);
        if (calleeId && calleeId !== callerSym.id) {
          graph.addCallEdge(callerSym.id, calleeId);
        }
      }
    }
  }
}

/**
 * Try to extract a simple callee name from a call expression's left-hand side.
 * Handles: `foo()`, `this.foo()`, `bar.baz()`.
 */
function extractCalleeName(expr: Node): string | null {
  // Simple identifier:  foo()
  if (Node.isIdentifier(expr)) {
    return expr.getText();
  }

  // Property access: this.foo(), bar.baz()
  if (Node.isPropertyAccessExpression(expr)) {
    const propName = expr.getName();
    const obj = expr.getExpression();

    // this.foo → try to match as ClassName.foo
    if (obj.getKind() === SyntaxKind.ThisKeyword) {
      // We'll try just the property name — methods are registered
      // under both "methodName" and "Class.methodName"
      return propName;
    }

    // obj.method — try qualified form
    if (Node.isIdentifier(obj)) {
      return `${obj.getText()}.${propName}`;
    }

    // Fall back to just the property name
    return propName;
  }

  return null;
}

/**
 * Find the AST node(s) that correspond to a discovered symbol,
 * based on its line range. We match the first function/method/class
 * node that starts on the symbol's start line.
 */
function findNodesInRange(
  sourceFile: SourceFile,
  sym: SymbolInfo,
): Node[] {
  const results: Node[] = [];
  const kindMap: Record<string, SyntaxKind[]> = {
    'function': [SyntaxKind.FunctionDeclaration],
    'method': [SyntaxKind.MethodDeclaration],
    'constructor': [SyntaxKind.Constructor],
    'arrow-function': [SyntaxKind.VariableStatement],
    'accessor': [SyntaxKind.GetAccessor, SyntaxKind.SetAccessor],
    'class': [SyntaxKind.ClassDeclaration],
  };

  const kinds = kindMap[sym.kind] ?? [];
  for (const kind of kinds) {
    for (const node of sourceFile.getDescendantsOfKind(kind)) {
      if (node.getStartLineNumber() === sym.range.startLine) {
        results.push(node);
      }
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// SymbolIndex (implements ISymbolIndex)
// ---------------------------------------------------------------------------

export class SymbolIndex implements ISymbolIndex {
  private readonly graph: SymbolGraph;

  private constructor(graph: SymbolGraph) {
    this.graph = graph;
  }

  // ========================================================================
  // Factory: build from source files
  // ========================================================================

  /**
   * Build a SymbolIndex from an array of (sourceFile, relativePath) pairs.
   * This is the main construction entry point.
   */
  static build(
    files: Array<{ sourceFile: SourceFile; relativePath: string }>,
  ): SymbolIndex {
    const graph = new SymbolGraph();

    for (const { sourceFile, relativePath } of files) {
      // 1. Discover symbols
      const symbols = discoverFileSymbols(sourceFile, relativePath);

      // 2. Register in graph
      for (const sym of symbols) {
        graph.addSymbol(sym);
      }

      // 3. Resolve intra-file call edges
      resolveIntraFileCalls(sourceFile, symbols, graph);
    }

    return new SymbolIndex(graph);
  }

  /**
   * Build from pre-discovered symbols and a pre-built graph.
   * Useful for testing.
   */
  static fromGraph(graph: SymbolGraph): SymbolIndex {
    return new SymbolIndex(graph);
  }

  // ========================================================================
  // ISymbolIndex implementation
  // ========================================================================

  getAllSymbols(): SymbolInfo[] {
    return this.graph.getAllSymbols();
  }

  getSymbol(id: string): SymbolInfo | undefined {
    return this.graph.getSymbol(id);
  }

  getSymbolsInFile(filePath: string): SymbolInfo[] {
    return this.graph.getSymbolsInFile(filePath);
  }

  getExportedSymbols(filePath: string): SymbolInfo[] {
    return this.graph.getExportedSymbols(filePath);
  }

  getContainedSymbols(containerId: string): SymbolInfo[] {
    return this.graph.getContainedSymbols(containerId);
  }

  getCallees(symbolId: string): SymbolInfo[] {
    return this.graph.getCallees(symbolId);
  }

  getCallers(symbolId: string): SymbolInfo[] {
    return this.graph.getCallers(symbolId);
  }

  getNeighborhood(symbolId: string): SymbolInfo[] {
    return this.graph.getNeighborhood(symbolId);
  }

  /**
   * Best-effort matching of a finding's symbolName to a discovered symbol.
   *
   * Matching strategy (first hit wins):
   *   1. Exact name match
   *   2. Qualified name match (e.g. "Class.method")
   *   3. Suffix match (finding may use short name for a method)
   */
  findSymbolForFinding(
    filePath: string,
    symbolName: string | undefined,
  ): SymbolInfo | undefined {
    if (!symbolName) return undefined;

    const fileSymbols = this.graph.getSymbolsInFile(filePath);
    if (fileSymbols.length === 0) return undefined;

    // 1. Exact name
    const exactName = fileSymbols.find((s) => s.name === symbolName);
    if (exactName) return exactName;

    // 2. Qualified name
    const exactQualified = fileSymbols.find((s) => s.qualifiedName === symbolName);
    if (exactQualified) return exactQualified;

    // 3. Suffix match (e.g. symbolName = "validate" matches "UserService.validate")
    const suffix = fileSymbols.find(
      (s) => s.qualifiedName.endsWith(`.${symbolName}`),
    );
    if (suffix) return suffix;

    return undefined;
  }

  /** Check if two symbols are structurally related (call, containment, sibling). */
  areRelated(symbolIdA: string, symbolIdB: string): boolean {
    if (symbolIdA === symbolIdB) return true;

    // Direct call edge in either direction
    const calleesA = this.graph.getCallees(symbolIdA);
    if (calleesA.some((s) => s.id === symbolIdB)) return true;
    const calleesB = this.graph.getCallees(symbolIdB);
    if (calleesB.some((s) => s.id === symbolIdA)) return true;

    // Same container (siblings)
    const symA = this.graph.getSymbol(symbolIdA);
    const symB = this.graph.getSymbol(symbolIdB);
    if (symA?.containerId && symA.containerId === symB?.containerId) return true;

    // One contains the other
    if (symA?.containerId === symbolIdB || symB?.containerId === symbolIdA) return true;

    return false;
  }

  /**
   * Describe the relationship between two symbols in human-readable text.
   * Used by the planner to enrich rationales.
   */
  describeRelationship(symbolIdA: string, symbolIdB: string): string | null {
    const symA = this.graph.getSymbol(symbolIdA);
    const symB = this.graph.getSymbol(symbolIdB);
    if (!symA || !symB) return null;

    // Containment
    if (symA.containerId === symbolIdB) {
      return `${symA.name} is contained in ${symB.name}`;
    }
    if (symB.containerId === symbolIdA) {
      return `${symB.name} is contained in ${symA.name}`;
    }

    // Mutual calls
    const aCallsB = this.graph.getCallees(symbolIdA).some((s) => s.id === symbolIdB);
    const bCallsA = this.graph.getCallees(symbolIdB).some((s) => s.id === symbolIdA);
    if (aCallsB && bCallsA) {
      return `${symA.name} and ${symB.name} call each other`;
    }
    if (aCallsB) {
      return `${symA.name} calls ${symB.name}`;
    }
    if (bCallsA) {
      return `${symB.name} calls ${symA.name}`;
    }

    // Siblings
    if (symA.containerId && symA.containerId === symB.containerId) {
      const parent = this.graph.getSymbol(symA.containerId);
      const parentName = parent?.name ?? 'the same class';
      return `${symA.name} and ${symB.name} are siblings in ${parentName}`;
    }

    return null;
  }

  /** Expose the internal graph (for testing and advanced consumers). */
  getGraph(): SymbolGraph {
    return this.graph;
  }

  get fileCount(): number {
    return this.graph.fileCount;
  }

  get symbolCount(): number {
    return this.graph.symbolCount;
  }
}
