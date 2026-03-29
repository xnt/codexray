/**
 * Tests for SymbolGraph and SymbolIndex.
 *
 * - Graph construction (containment, call edges, ownership)
 * - SymbolIndex queries (neighbourhood, findSymbolForFinding)
 * - Intra-file call edge resolution via SymbolIndex.build()
 */

import { describe, it, expect } from 'vitest';
import { Project } from 'ts-morph';
import { SymbolGraph } from '../../src/symbols/graph.js';
import { SymbolIndex } from '../../src/symbols/symbol-index.js';
import { buildSymbolId } from '../../src/symbols/types.js';
import type { SymbolInfo } from '../../src/symbols/types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeSym(overrides: Partial<SymbolInfo> & { id: string; name: string }): SymbolInfo {
  return {
    kind: 'function',
    qualifiedName: overrides.name,
    filePath: 'src/test.ts',
    range: { startLine: 1, endLine: 5 },
    isExported: false,
    ...overrides,
  };
}

function createSourceFile(code: string, filename = 'test.ts') {
  const project = new Project({ useInMemoryFileSystem: true });
  return project.createSourceFile(filename, code);
}

// ---------------------------------------------------------------------------
// SymbolGraph basics
// ---------------------------------------------------------------------------

describe('SymbolGraph', () => {
  it('registers symbols and retrieves by ID', () => {
    const g = new SymbolGraph();
    const sym = makeSym({ id: 'a::function::foo', name: 'foo' });
    g.addSymbol(sym);

    expect(g.getSymbol('a::function::foo')).toBe(sym);
    expect(g.symbolCount).toBe(1);
  });

  it('tracks file ownership', () => {
    const g = new SymbolGraph();
    g.addSymbol(makeSym({ id: 'src/a.ts::function::foo', name: 'foo', filePath: 'src/a.ts' }));
    g.addSymbol(makeSym({ id: 'src/a.ts::function::bar', name: 'bar', filePath: 'src/a.ts' }));
    g.addSymbol(makeSym({ id: 'src/b.ts::function::baz', name: 'baz', filePath: 'src/b.ts' }));

    expect(g.getSymbolsInFile('src/a.ts')).toHaveLength(2);
    expect(g.getSymbolsInFile('src/b.ts')).toHaveLength(1);
    expect(g.getSymbolsInFile('src/nope.ts')).toHaveLength(0);
    expect(g.fileCount).toBe(2);
  });

  it('tracks exported symbols', () => {
    const g = new SymbolGraph();
    g.addSymbol(makeSym({ id: 'a::function::pub', name: 'pub', isExported: true }));
    g.addSymbol(makeSym({ id: 'a::function::priv', name: 'priv', isExported: false }));

    const exported = g.getExportedSymbols('src/test.ts');
    expect(exported).toHaveLength(1);
    expect(exported[0].name).toBe('pub');
  });

  it('auto-creates containment edges from containerId', () => {
    const g = new SymbolGraph();
    const cls = makeSym({ id: 'a::class::Svc', name: 'Svc', kind: 'class' });
    const method = makeSym({
      id: 'a::method::Svc.run',
      name: 'run',
      kind: 'method',
      containerId: 'a::class::Svc',
    });

    g.addSymbol(cls);
    g.addSymbol(method);

    expect(g.getContainedSymbols('a::class::Svc')).toHaveLength(1);
    expect(g.getContainedSymbols('a::class::Svc')[0].id).toBe('a::method::Svc.run');
    expect(g.getParent('a::method::Svc.run')?.id).toBe('a::class::Svc');
  });

  it('manages call edges', () => {
    const g = new SymbolGraph();
    const a = makeSym({ id: 'f::function::a', name: 'a' });
    const b = makeSym({ id: 'f::function::b', name: 'b' });
    g.addSymbol(a);
    g.addSymbol(b);
    g.addCallEdge(a.id, b.id);

    expect(g.getCallees(a.id).map((s) => s.id)).toEqual([b.id]);
    expect(g.getCallers(b.id).map((s) => s.id)).toEqual([a.id]);
    expect(g.getCallees(b.id)).toHaveLength(0);
    expect(g.getCallers(a.id)).toHaveLength(0);
  });

  it('ignores self-call edges', () => {
    const g = new SymbolGraph();
    const a = makeSym({ id: 'f::function::a', name: 'a' });
    g.addSymbol(a);
    g.addCallEdge(a.id, a.id);

    expect(g.getCallees(a.id)).toHaveLength(0);
  });

  it('getAllEdges returns both containment and call edges', () => {
    const g = new SymbolGraph();
    const cls = makeSym({ id: 'c::class::C', name: 'C', kind: 'class' });
    const m = makeSym({ id: 'c::method::C.m', name: 'm', kind: 'method', containerId: 'c::class::C' });
    const f = makeSym({ id: 'c::function::helper', name: 'helper' });
    g.addSymbol(cls);
    g.addSymbol(m);
    g.addSymbol(f);
    g.addCallEdge(m.id, f.id);

    const edges = g.getAllEdges();
    expect(edges).toHaveLength(2);

    const containsEdge = edges.find((e) => e.kind === 'contains');
    expect(containsEdge).toBeDefined();
    expect(containsEdge!.from).toBe(cls.id);
    expect(containsEdge!.to).toBe(m.id);

    const callEdge = edges.find((e) => e.kind === 'calls');
    expect(callEdge).toBeDefined();
    expect(callEdge!.from).toBe(m.id);
    expect(callEdge!.to).toBe(f.id);
  });

  it('getSiblings returns other children of the same parent', () => {
    const g = new SymbolGraph();
    const cls = makeSym({ id: 'x::class::C', name: 'C', kind: 'class' });
    const m1 = makeSym({ id: 'x::method::C.a', name: 'a', kind: 'method', containerId: cls.id });
    const m2 = makeSym({ id: 'x::method::C.b', name: 'b', kind: 'method', containerId: cls.id });
    g.addSymbol(cls);
    g.addSymbol(m1);
    g.addSymbol(m2);

    const siblings = g.getSiblings(m1.id);
    expect(siblings).toHaveLength(1);
    expect(siblings[0].id).toBe(m2.id);
  });

  it('getNeighborhood includes self, callees, callers, and siblings', () => {
    const g = new SymbolGraph();
    const cls = makeSym({ id: 'n::class::C', name: 'C', kind: 'class' });
    const m1 = makeSym({ id: 'n::method::C.m1', name: 'm1', kind: 'method', containerId: cls.id });
    const m2 = makeSym({ id: 'n::method::C.m2', name: 'm2', kind: 'method', containerId: cls.id });
    const helper = makeSym({ id: 'n::function::helper', name: 'helper' });
    const caller = makeSym({ id: 'n::function::caller', name: 'caller' });

    g.addSymbol(cls);
    g.addSymbol(m1);
    g.addSymbol(m2);
    g.addSymbol(helper);
    g.addSymbol(caller);

    // m1 calls helper, caller calls m1, m2 is sibling
    g.addCallEdge(m1.id, helper.id);
    g.addCallEdge(caller.id, m1.id);

    const hood = g.getNeighborhood(m1.id);
    const ids = hood.map((s) => s.id);

    expect(ids).toContain(m1.id);      // self
    expect(ids).toContain(helper.id);   // callee
    expect(ids).toContain(caller.id);   // caller
    expect(ids).toContain(m2.id);       // sibling
    expect(ids).not.toContain(cls.id);  // parent class is not in the neighborhood
  });
});

// ---------------------------------------------------------------------------
// SymbolIndex
// ---------------------------------------------------------------------------

describe('SymbolIndex', () => {
  it('can be built from a pre-built graph', () => {
    const g = new SymbolGraph();
    g.addSymbol(makeSym({ id: 'a::function::foo', name: 'foo' }));

    const idx = SymbolIndex.fromGraph(g);
    expect(idx.symbolCount).toBe(1);
    expect(idx.getSymbol('a::function::foo')?.name).toBe('foo');
  });

  describe('findSymbolForFinding', () => {
    it('matches by exact name', () => {
      const g = new SymbolGraph();
      g.addSymbol(makeSym({ id: 'src/a.ts::function::foo', name: 'foo', filePath: 'src/a.ts' }));
      g.addSymbol(makeSym({ id: 'src/a.ts::function::bar', name: 'bar', filePath: 'src/a.ts' }));
      const idx = SymbolIndex.fromGraph(g);

      expect(idx.findSymbolForFinding('src/a.ts', 'foo')?.name).toBe('foo');
      expect(idx.findSymbolForFinding('src/a.ts', 'bar')?.name).toBe('bar');
    });

    it('matches by qualified name', () => {
      const g = new SymbolGraph();
      g.addSymbol(makeSym({
        id: 'src/a.ts::method::Svc.run',
        name: 'run',
        qualifiedName: 'Svc.run',
        kind: 'method',
        filePath: 'src/a.ts',
      }));
      const idx = SymbolIndex.fromGraph(g);

      expect(idx.findSymbolForFinding('src/a.ts', 'Svc.run')?.name).toBe('run');
    });

    it('matches by suffix (finding uses short name for method)', () => {
      const g = new SymbolGraph();
      g.addSymbol(makeSym({
        id: 'src/a.ts::method::Svc.validate',
        name: 'validate',
        qualifiedName: 'Svc.validate',
        kind: 'method',
        filePath: 'src/a.ts',
      }));
      const idx = SymbolIndex.fromGraph(g);

      // "validate" should still match Svc.validate via suffix
      expect(idx.findSymbolForFinding('src/a.ts', 'validate')?.qualifiedName).toBe('Svc.validate');
    });

    it('returns undefined for unknown symbol', () => {
      const g = new SymbolGraph();
      g.addSymbol(makeSym({ id: 'src/a.ts::function::foo', name: 'foo', filePath: 'src/a.ts' }));
      const idx = SymbolIndex.fromGraph(g);

      expect(idx.findSymbolForFinding('src/a.ts', 'nope')).toBeUndefined();
    });

    it('returns undefined when symbolName is undefined', () => {
      const g = new SymbolGraph();
      const idx = SymbolIndex.fromGraph(g);
      expect(idx.findSymbolForFinding('src/a.ts', undefined)).toBeUndefined();
    });
  });

  describe('areRelated', () => {
    it('detects call relationship', () => {
      const g = new SymbolGraph();
      const a = makeSym({ id: 'x::function::a', name: 'a' });
      const b = makeSym({ id: 'x::function::b', name: 'b' });
      g.addSymbol(a);
      g.addSymbol(b);
      g.addCallEdge(a.id, b.id);

      const idx = SymbolIndex.fromGraph(g);
      expect(idx.areRelated(a.id, b.id)).toBe(true);
      expect(idx.areRelated(b.id, a.id)).toBe(true); // reverse direction
    });

    it('detects sibling relationship', () => {
      const g = new SymbolGraph();
      const cls = makeSym({ id: 'x::class::C', name: 'C', kind: 'class' });
      const m1 = makeSym({ id: 'x::method::C.a', name: 'a', kind: 'method', containerId: cls.id });
      const m2 = makeSym({ id: 'x::method::C.b', name: 'b', kind: 'method', containerId: cls.id });
      g.addSymbol(cls);
      g.addSymbol(m1);
      g.addSymbol(m2);

      const idx = SymbolIndex.fromGraph(g);
      expect(idx.areRelated(m1.id, m2.id)).toBe(true);
    });

    it('detects containment relationship', () => {
      const g = new SymbolGraph();
      const cls = makeSym({ id: 'x::class::C', name: 'C', kind: 'class' });
      const m = makeSym({ id: 'x::method::C.a', name: 'a', kind: 'method', containerId: cls.id });
      g.addSymbol(cls);
      g.addSymbol(m);

      const idx = SymbolIndex.fromGraph(g);
      expect(idx.areRelated(cls.id, m.id)).toBe(true);
    });

    it('returns false for unrelated symbols', () => {
      const g = new SymbolGraph();
      const a = makeSym({ id: 'x::function::a', name: 'a', filePath: 'src/x.ts' });
      const b = makeSym({ id: 'y::function::b', name: 'b', filePath: 'src/y.ts' });
      g.addSymbol(a);
      g.addSymbol(b);

      const idx = SymbolIndex.fromGraph(g);
      expect(idx.areRelated(a.id, b.id)).toBe(false);
    });
  });

  describe('describeRelationship', () => {
    it('describes mutual calls', () => {
      const g = new SymbolGraph();
      const a = makeSym({ id: 'x::function::a', name: 'a' });
      const b = makeSym({ id: 'x::function::b', name: 'b' });
      g.addSymbol(a);
      g.addSymbol(b);
      g.addCallEdge(a.id, b.id);
      g.addCallEdge(b.id, a.id);

      const idx = SymbolIndex.fromGraph(g);
      const desc = idx.describeRelationship(a.id, b.id);
      expect(desc).toContain('call each other');
    });

    it('describes one-way call', () => {
      const g = new SymbolGraph();
      const a = makeSym({ id: 'x::function::a', name: 'a' });
      const b = makeSym({ id: 'x::function::b', name: 'b' });
      g.addSymbol(a);
      g.addSymbol(b);
      g.addCallEdge(a.id, b.id);

      const idx = SymbolIndex.fromGraph(g);
      expect(idx.describeRelationship(a.id, b.id)).toContain('a calls b');
    });

    it('describes sibling relationship', () => {
      const g = new SymbolGraph();
      const cls = makeSym({ id: 'x::class::C', name: 'C', kind: 'class' });
      const m1 = makeSym({ id: 'x::method::C.a', name: 'a', kind: 'method', containerId: cls.id });
      const m2 = makeSym({ id: 'x::method::C.b', name: 'b', kind: 'method', containerId: cls.id });
      g.addSymbol(cls);
      g.addSymbol(m1);
      g.addSymbol(m2);

      const idx = SymbolIndex.fromGraph(g);
      expect(idx.describeRelationship(m1.id, m2.id)).toContain('siblings in C');
    });
  });
});

// ---------------------------------------------------------------------------
// Intra-file call resolution (via SymbolIndex.build)
// ---------------------------------------------------------------------------

describe('SymbolIndex.build — intra-file call resolution', () => {
  it('detects direct function-to-function calls', () => {
    const sf = createSourceFile(`
function helper(x: string): string {
  return x.trim();
}

function main(): string {
  return helper("hello");
}
    `);

    const idx = SymbolIndex.build([{ sourceFile: sf, relativePath: 'src/calls.ts' }]);

    const mainSym = idx.getSymbol(buildSymbolId('src/calls.ts', 'function', 'main'));
    const helperSym = idx.getSymbol(buildSymbolId('src/calls.ts', 'function', 'helper'));
    expect(mainSym).toBeDefined();
    expect(helperSym).toBeDefined();

    // main → helper
    const callees = idx.getCallees(mainSym!.id);
    expect(callees.map((s) => s.name)).toContain('helper');

    // helper has main as a caller
    const callers = idx.getCallers(helperSym!.id);
    expect(callers.map((s) => s.name)).toContain('main');
  });

  it('detects method-to-method calls via this', () => {
    const sf = createSourceFile(`
class Svc {
  validate(): boolean {
    return true;
  }
  process(): void {
    this.validate();
  }
}
    `);

    const idx = SymbolIndex.build([{ sourceFile: sf, relativePath: 'src/svc.ts' }]);

    const processId = buildSymbolId('src/svc.ts', 'method', 'Svc.process');
    const validateId = buildSymbolId('src/svc.ts', 'method', 'Svc.validate');

    const callees = idx.getCallees(processId);
    expect(callees.map((s) => s.id)).toContain(validateId);
  });

  it('detects arrow function calling a regular function', () => {
    const sf = createSourceFile(`
function compute(x: number): number {
  return x * 2;
}

const run = () => {
  return compute(5);
};
    `);

    const idx = SymbolIndex.build([{ sourceFile: sf, relativePath: 'src/mix.ts' }]);

    const runId = buildSymbolId('src/mix.ts', 'arrow-function', 'run');
    const computeId = buildSymbolId('src/mix.ts', 'function', 'compute');

    const callees = idx.getCallees(runId);
    expect(callees.map((s) => s.id)).toContain(computeId);
  });

  it('does not create cross-file call edges in v1', () => {
    const sf1 = createSourceFile(`
export function shared(): void {}
    `, 'shared.ts');

    const sf2 = createSourceFile(`
function consumer(): void {
  shared();
}
    `, 'consumer.ts');

    const idx = SymbolIndex.build([
      { sourceFile: sf1, relativePath: 'src/shared.ts' },
      { sourceFile: sf2, relativePath: 'src/consumer.ts' },
    ]);

    const consumerId = buildSymbolId('src/consumer.ts', 'function', 'consumer');
    // No callee edge because `shared` is in a different file
    const callees = idx.getCallees(consumerId);
    // The call to `shared()` should NOT resolve because there's no `shared` symbol
    // declared in consumer.ts
    expect(callees.map((s) => s.name)).not.toContain('shared');
  });

  it('builds complete index from multiple files', () => {
    const sf1 = createSourceFile(`
export function foo(): void {}
function bar(): void { foo(); }
    `, 'a.ts');

    const sf2 = createSourceFile(`
export class Util {
  help(): void {}
}
    `, 'b.ts');

    const idx = SymbolIndex.build([
      { sourceFile: sf1, relativePath: 'src/a.ts' },
      { sourceFile: sf2, relativePath: 'src/b.ts' },
    ]);

    expect(idx.fileCount).toBe(2);
    expect(idx.symbolCount).toBe(4); // foo, bar, Util, Util.help
    expect(idx.getSymbolsInFile('src/a.ts')).toHaveLength(2);
    expect(idx.getSymbolsInFile('src/b.ts')).toHaveLength(2);
  });
});
