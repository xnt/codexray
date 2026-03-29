/**
 * Tests for the symbols-html reporter.
 */

import { describe, it, expect } from 'vitest';
import { formatSymbolsHtml } from '../../src/reporters/symbols-html.js';
import { SymbolGraph } from '../../src/symbols/graph.js';
import { SymbolIndex } from '../../src/symbols/symbol-index.js';
import type { SymbolInfo } from '../../src/symbols/types.js';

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

describe('symbols-html reporter', () => {
  it('generates valid HTML document', () => {
    const html = formatSymbolsHtml(buildIndex([]));
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<html');
    expect(html).toContain('</html>');
  });

  it('uses custom title', () => {
    const html = formatSymbolsHtml(buildIndex([]), { title: 'My Symbols' });
    expect(html).toContain('<title>My Symbols</title>');
    expect(html).toContain('My Symbols');
  });

  it('includes summary statistics', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts', isExported: true }),
      sym({ id: 'a::function::bar', name: 'bar', filePath: 'src/a.ts' }),
    ];
    const html = formatSymbolsHtml(buildIndex(symbols));
    expect(html).toContain('<strong>1</strong> files');
    expect(html).toContain('<strong>2</strong> symbols');
    expect(html).toContain('<strong>1</strong> exported');
  });

  it('renders kind breakdown', () => {
    const symbols = [
      sym({ id: 'a::function::f', name: 'f', filePath: 'src/a.ts', kind: 'function' }),
      sym({ id: 'a::class::C', name: 'C', filePath: 'src/a.ts', kind: 'class' }),
    ];
    const html = formatSymbolsHtml(buildIndex(symbols));
    expect(html).toContain('Symbol Kinds');
    expect(html).toContain('function');
    expect(html).toContain('class');
  });

  it('renders per-file sections', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts' }),
      sym({ id: 'b::function::bar', name: 'bar', filePath: 'src/b.ts' }),
    ];
    const html = formatSymbolsHtml(buildIndex(symbols));
    expect(html).toContain('src/a.ts');
    expect(html).toContain('src/b.ts');
    expect(html).toContain('1 symbol');
  });

  it('renders symbol table with names and kinds', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts', kind: 'function', isExported: true }),
    ];
    const html = formatSymbolsHtml(buildIndex(symbols));
    expect(html).toContain('foo');
    expect(html).toContain('kind-function');
    expect(html).toContain('exported');
  });

  it('renders call edge tags', () => {
    const symbols = [
      sym({ id: 'a::function::foo', name: 'foo', filePath: 'src/a.ts' }),
      sym({ id: 'a::function::bar', name: 'bar', filePath: 'src/a.ts' }),
    ];
    const html = formatSymbolsHtml(buildIndex(symbols, [['a::function::foo', 'a::function::bar']]));
    expect(html).toContain('call-out');
    expect(html).toContain('call-in');
    expect(html).toContain('bar'); // callee
    expect(html).toContain('foo'); // caller
  });

  it('renders class members as child rows', () => {
    const cls = sym({ id: 'a::class::Svc', name: 'Svc', filePath: 'src/a.ts', kind: 'class' });
    const method = sym({ id: 'a::method::Svc.run', name: 'run', qualifiedName: 'Svc.run', filePath: 'src/a.ts', kind: 'method', containerId: 'a::class::Svc' });
    const html = formatSymbolsHtml(buildIndex([cls, method]));
    expect(html).toContain('child-row');
    expect(html).toContain('run');
  });

  it('escapes HTML in symbol names', () => {
    const symbols = [
      sym({ id: 'a::function::<bad>', name: '<bad>', filePath: 'src/a.ts' }),
    ];
    const html = formatSymbolsHtml(buildIndex(symbols));
    expect(html).toContain('&lt;bad&gt;');
    expect(html).not.toContain('name: <bad>');
  });

  it('includes CSS styles', () => {
    const html = formatSymbolsHtml(buildIndex([]));
    expect(html).toContain('<style>');
    expect(html).toContain('.file-section');
  });

  it('includes toggle script', () => {
    const html = formatSymbolsHtml(buildIndex([]));
    expect(html).toContain('<script>');
    expect(html).toContain('toggleFile');
  });

  it('renders footer with attribution', () => {
    const html = formatSymbolsHtml(buildIndex([]));
    expect(html).toContain('Codexray');
    expect(html).toContain('Vicente Plata');
  });
});
