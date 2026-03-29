/**
 * Symbol subsystem barrel exports for Codexray.
 */

// Types
export type {
  SymbolKind,
  SymbolInfo,
  SymbolRange,
  EdgeKind,
  SymbolEdge,
  ISymbolIndex,
} from './types.js';
export { buildSymbolId } from './types.js';

// Discovery
export { discoverFileSymbols } from './discovery.js';

// Graph
export { SymbolGraph } from './graph.js';

// Index (main public API)
export { SymbolIndex } from './symbol-index.js';
