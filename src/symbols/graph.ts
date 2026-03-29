/**
 * SymbolGraph — low-level directed graph of symbol relationships.
 *
 * Stores three kinds of edges as adjacency lists:
 *   - containment  (class → method/constructor/accessor)
 *   - calls        (caller → callee, intra-file only in v1)
 *   - ownership    (filePath → symbol[])
 *
 * This is a mutable builder; the read-only query façade is SymbolIndex.
 */

import type { SymbolInfo, SymbolEdge } from './types.js';

// ---------------------------------------------------------------------------
// SymbolGraph
// ---------------------------------------------------------------------------

export class SymbolGraph {
  // ---- symbol storage ----------------------------------------------------
  private readonly _symbols = new Map<string, SymbolInfo>();

  // ---- adjacency lists ---------------------------------------------------
  /** containment: parent → child IDs */
  private readonly _children = new Map<string, Set<string>>();
  /** containment: child → parent ID */
  private readonly _parent = new Map<string, string>();

  /** calls: caller → callee IDs */
  private readonly _callees = new Map<string, Set<string>>();
  /** calls: callee → caller IDs (reverse index) */
  private readonly _callers = new Map<string, Set<string>>();

  // ---- ownership (file → symbols) ----------------------------------------
  private readonly _fileSymbols = new Map<string, Set<string>>();

  // ---- exported symbols per file -----------------------------------------
  private readonly _fileExports = new Map<string, Set<string>>();

  // ========================================================================
  // Mutators (used during graph construction)
  // ========================================================================

  /** Register a symbol in the graph. */
  addSymbol(sym: SymbolInfo): void {
    this._symbols.set(sym.id, sym);

    // Ownership: file → symbol
    const fileSet = this._fileSymbols.get(sym.filePath) ?? new Set();
    fileSet.add(sym.id);
    this._fileSymbols.set(sym.filePath, fileSet);

    // Track exports
    if (sym.isExported) {
      const expSet = this._fileExports.get(sym.filePath) ?? new Set();
      expSet.add(sym.id);
      this._fileExports.set(sym.filePath, expSet);
    }

    // Containment edge from container → this symbol
    if (sym.containerId) {
      this.addContainmentEdge(sym.containerId, sym.id);
    }
  }

  /** Add a containment edge (parent → child). */
  addContainmentEdge(parentId: string, childId: string): void {
    const children = this._children.get(parentId) ?? new Set();
    children.add(childId);
    this._children.set(parentId, children);
    this._parent.set(childId, parentId);
  }

  /** Add a call edge (caller → callee). */
  addCallEdge(callerId: string, calleeId: string): void {
    // Avoid self-calls (recursive) as noise in v1
    if (callerId === calleeId) return;

    const callees = this._callees.get(callerId) ?? new Set();
    callees.add(calleeId);
    this._callees.set(callerId, callees);

    const callers = this._callers.get(calleeId) ?? new Set();
    callers.add(callerId);
    this._callers.set(calleeId, callers);
  }

  // ========================================================================
  // Queries (used by SymbolIndex)
  // ========================================================================

  getSymbol(id: string): SymbolInfo | undefined {
    return this._symbols.get(id);
  }

  getAllSymbols(): SymbolInfo[] {
    return [...this._symbols.values()];
  }

  getSymbolsInFile(filePath: string): SymbolInfo[] {
    const ids = this._fileSymbols.get(filePath);
    if (!ids) return [];
    return [...ids].map((id) => this._symbols.get(id)!).filter(Boolean);
  }

  getExportedSymbols(filePath: string): SymbolInfo[] {
    const ids = this._fileExports.get(filePath);
    if (!ids) return [];
    return [...ids].map((id) => this._symbols.get(id)!).filter(Boolean);
  }

  getContainedSymbols(containerId: string): SymbolInfo[] {
    const ids = this._children.get(containerId);
    if (!ids) return [];
    return [...ids].map((id) => this._symbols.get(id)!).filter(Boolean);
  }

  getParent(symbolId: string): SymbolInfo | undefined {
    const parentId = this._parent.get(symbolId);
    return parentId ? this._symbols.get(parentId) : undefined;
  }

  getCallees(symbolId: string): SymbolInfo[] {
    const ids = this._callees.get(symbolId);
    if (!ids) return [];
    return [...ids].map((id) => this._symbols.get(id)!).filter(Boolean);
  }

  getCallers(symbolId: string): SymbolInfo[] {
    const ids = this._callers.get(symbolId);
    if (!ids) return [];
    return [...ids].map((id) => this._symbols.get(id)!).filter(Boolean);
  }

  /** Get sibling symbols (same parent container). */
  getSiblings(symbolId: string): SymbolInfo[] {
    const parentId = this._parent.get(symbolId);
    if (!parentId) return [];
    const siblings = this._children.get(parentId);
    if (!siblings) return [];
    return [...siblings]
      .filter((id) => id !== symbolId)
      .map((id) => this._symbols.get(id)!)
      .filter(Boolean);
  }

  /**
   * Compute the neighbourhood of a symbol:
   *   - the symbol itself
   *   - its direct callees and callers
   *   - its siblings within the same container
   * De-duplicated and deterministically ordered by ID.
   */
  getNeighborhood(symbolId: string): SymbolInfo[] {
    const seen = new Set<string>();
    const result: SymbolInfo[] = [];

    const add = (sym: SymbolInfo | undefined) => {
      if (sym && !seen.has(sym.id)) {
        seen.add(sym.id);
        result.push(sym);
      }
    };

    // Self
    add(this._symbols.get(symbolId));

    // Callees + callers
    for (const s of this.getCallees(symbolId)) add(s);
    for (const s of this.getCallers(symbolId)) add(s);

    // Siblings
    for (const s of this.getSiblings(symbolId)) add(s);

    // Sort deterministically
    result.sort((a, b) => a.id.localeCompare(b.id));
    return result;
  }

  /** All edges (for testing / serialisation). */
  getAllEdges(): SymbolEdge[] {
    const edges: SymbolEdge[] = [];

    for (const [parentId, children] of this._children) {
      for (const childId of children) {
        edges.push({ kind: 'contains', from: parentId, to: childId });
      }
    }

    for (const [callerId, callees] of this._callees) {
      for (const calleeId of callees) {
        edges.push({ kind: 'calls', from: callerId, to: calleeId });
      }
    }

    return edges;
  }

  getFilePaths(): string[] {
    return [...this._fileSymbols.keys()];
  }

  get symbolCount(): number {
    return this._symbols.size;
  }

  get fileCount(): number {
    return this._fileSymbols.size;
  }

  get edgeCount(): number {
    let count = 0;
    for (const s of this._children.values()) count += s.size;
    for (const s of this._callees.values()) count += s.size;
    return count;
  }
}
