/**
 * Tests for the symbols-terminal reporter.
 */

import { describe, it, expect } from 'vitest';
import { formatSymbolsTerminal } from '../../src/reporters/symbols-terminal.js';
import { SymbolGraph } from '../../src/symbols/graph.js';
import { SymbolIndex } from '../../src/symbols/symbol-index.js';
import type { SymbolInfo } from '../../src/symbols/types.js';

// Strip ANSI colour codes
function strip(s: string): string {
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}

function sym(overrides: Partial<SymbolInfo> & { id: string; name: string; filePath: string }): SymbolInfo {
  return {
    kind: 'function',
    qualifiedName: overrides.name,
    range: { startLine: 1, endLine: 10 },
    isExported: false,
    ...overrides,
  };
}

function buildIndex(symbols: SymbolInfo[], callEdges: [string, string][] = []): SymbolIndex {
  const graph = new SymbolGraph();
  for (const s of symbols) graph.addSymbol(s);
  for (const [from, to] of callEdges) graph.addCallEdge(from, to);
  return SymbolIndex.fromGraph(graph);
}

describe('symbols-terminal reporter', () => {
  it('renders the header box', () => {
    const idx = buildIndex([]);
    const out = strip(formatSymbolsTerminal(idx));
    expect(out).toContain('Codexray Symbol Explorer');
  });

  it('renders summary statistics', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts', isExported: true }),
      sym({ id: 'a::function::bar', name: 'bar', filePath: 'src/a.ts' }),
    ];
    const out = strip(formatSymbolsTerminal(buildIndex(symbols)));
    expect(out).toContain('Files scanned:');
    expect(out).toContain('Symbols found:');
    expect(out).toContain('Exported symbols:');
  });

  it('renders kind breakdown', () => {
    const symbols = [
      sym({ id: 'a::function::f', name: 'f', filePath: 'src/a.ts', kind: 'function' }),
      sym({ id: 'a::class::C', name: 'C', filePath: 'src/a.ts', kind: 'class' }),
    ];
    const out = strip(formatSymbolsTerminal(buildIndex(symbols)));
    expect(out).toContain('By kind');
    expect(out).toContain('function');
    expect(out).toContain('class');
  });

  it('renders file tree with file paths', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts' }),
    ];
    const out = strip(formatSymbolsTerminal(buildIndex(symbols)));
    expect(out).toContain('src/a.ts');
    expect(out).toContain('1 symbols');
  });

  it('renders symbol names with kind badges', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts', kind: 'function' }),
    ];
    const out = strip(formatSymbolsTerminal(buildIndex(symbols)));
    expect(out).toContain('foo');
    expect(out).toContain('function');
  });

  it('shows exported badge', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts', isExported: true }),
    ];
    const out = strip(formatSymbolsTerminal(buildIndex(symbols)));
    expect(out).toContain('exported');
  });

  it('shows line range', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts', range: { startLine: 5, endLine: 25 } }),
    ];
    const out = strip(formatSymbolsTerminal(buildIndex(symbols)));
    expect(out).toContain('L5');
    expect(out).toContain('25');
  });

  it('renders call edges for symbols', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts' }),
      sym({ id: 'a::function::bar', name: 'bar', filePath: 'src/a.ts' }),
    ];
    const out = strip(formatSymbolsTerminal(buildIndex(symbols, [['a::function::foo', 'a::function::bar']])));
    expect(out).toContain('calls');
    expect(out).toContain('bar');
  });

  it('renders class with children indented', () => {
    const cls = sym({ id: 'a::class::MyClass', name: 'MyClass', filePath: 'src/a.ts', kind: 'class' });
    const method = sym({ id: 'a::method::MyClass.run', name: 'run', qualifiedName: 'MyClass.run', filePath: 'src/a.ts', kind: 'method', containerId: 'a::class::MyClass' });
    const out = strip(formatSymbolsTerminal(buildIndex([cls, method])));
    expect(out).toContain('MyClass');
    expect(out).toContain('run');
  });

  it('hides summary when showSummary is false', () => {
    const symbols = [sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts' })];
    const out = strip(formatSymbolsTerminal(buildIndex(symbols), { showSummary: false }));
    expect(out).not.toContain('Files scanned:');
    expect(out).not.toContain('By kind');
  });

  it('renders the TLDR section', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts' }),
      sym({ id: 'a::function::bar', name: 'bar', filePath: 'src/a.ts' }),
    ];
    const out = strip(formatSymbolsTerminal(buildIndex(symbols)));
    expect(out).toContain('TLDR');
    expect(out).toContain('Busiest files');
    expect(out).toContain('Public surface:');
    expect(out).toContain('At a glance:');
  });

  it('renders footer attribution', () => {
    const out = strip(formatSymbolsTerminal(buildIndex([])));
    expect(out).toContain('Codexray');
    expect(out).toContain('Vicente Plata');
  });

  it('handles empty graph gracefully', () => {
    const out = strip(formatSymbolsTerminal(buildIndex([])));
    expect(out).toContain('Symbols found:');
    expect(out).toContain('0');
  });
});
