/**
 * Symbol-level semantic analysis types for Codexray.
 *
 * These types define the core symbol model, graph edge types,
 * and the read-only index facade that consumers (planner, rules) use.
 */

// ---------------------------------------------------------------------------
// Symbol kind
// ---------------------------------------------------------------------------

export type SymbolKind =
  | 'function'
  | 'method'
  | 'arrow-function'
  | 'class'
  | 'constructor'
  | 'accessor';

// ---------------------------------------------------------------------------
// Symbol info
// ---------------------------------------------------------------------------

export interface SymbolInfo {
  /**
   * Stable, deterministic identity.
   * Format: `filePath::kind::qualifiedName`
   */
  id: string;

  /** Simple name (e.g. "processData", "validate") */
  name: string;

  /**
   * Qualified name including container.
   * Top-level: same as name.
   * Methods: "ClassName.methodName"
   */
  qualifiedName: string;

  /** The kind of symbol */
  kind: SymbolKind;

  /** Relative file path (matches finding.filePath) */
  filePath: string;

  /** Source location */
  range: SymbolRange;

  /** Whether this symbol is exported from its module */
  isExported: boolean;

  /**
   * Stable ID of the containing symbol (class for methods, etc.).
   * Undefined for top-level symbols.
   */
  containerId?: string;
}

export interface SymbolRange {
  startLine: number;
  endLine: number;
}

// ---------------------------------------------------------------------------
// Graph edge types
// ---------------------------------------------------------------------------

export type EdgeKind = 'contains' | 'calls';

export interface SymbolEdge {
  kind: EdgeKind;
  /** Source symbol ID */
  from: string;
  /** Target symbol ID */
  to: string;
}

// ---------------------------------------------------------------------------
// Read-only symbol index interface
// ---------------------------------------------------------------------------

/**
 * The public facade that consumers use to query the symbol graph.
 * Implementations are in symbol-index.ts.
 */
export interface ISymbolIndex {
  /** Get all discovered symbols across the project */
  getAllSymbols(): SymbolInfo[];

  /** Get a symbol by its stable ID */
  getSymbol(id: string): SymbolInfo | undefined;

  /** Get all symbols in a given file */
  getSymbolsInFile(filePath: string): SymbolInfo[];

  /** Get exported symbols in a given file */
  getExportedSymbols(filePath: string): SymbolInfo[];

  /** Get the children (contained symbols) of a class/namespace */
  getContainedSymbols(containerId: string): SymbolInfo[];

  /** Get direct callees of a symbol */
  getCallees(symbolId: string): SymbolInfo[];

  /** Get direct callers of a symbol */
  getCallers(symbolId: string): SymbolInfo[];

  /**
   * Get the neighbourhood of a symbol: itself, its callees/callers,
   * and siblings in the same container. This is the key query for
   * the planner's neighbourhood clustering.
   */
  getNeighborhood(symbolId: string): SymbolInfo[];

  /**
   * Find the best-matching SymbolInfo for a finding's symbolName
   * within a specific file.  Returns undefined if no match.
   */
  findSymbolForFinding(filePath: string, symbolName: string | undefined): SymbolInfo | undefined;

  /** Number of files indexed */
  readonly fileCount: number;

  /** Total number of symbols */
  readonly symbolCount: number;
}

// ---------------------------------------------------------------------------
// Stable ID construction
// ---------------------------------------------------------------------------

/**
 * Build a deterministic, stable symbol ID.
 */
export function buildSymbolId(filePath: string, kind: SymbolKind, qualifiedName: string): string {
  return `${filePath}::${kind}::${qualifiedName}`;
}
