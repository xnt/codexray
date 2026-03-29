/**
 * Tests for NeighborhoodClusteringStrategy and planner integration
 * with the SymbolIndex.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { SymbolGraph } from '../../src/symbols/graph.js';
import { SymbolIndex } from '../../src/symbols/symbol-index.js';
import { NeighborhoodClusteringStrategy } from '../../src/planner/clustering.js';
import { createRefactorPlan } from '../../src/planner/planner.js';
import type { SymbolInfo } from '../../src/symbols/types.js';
import type { FindingEntry } from '../../src/planner/types.js';
import type { Finding, FindingsResult, Severity, Confidence } from '../../src/findings/types.js';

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

function makeEntry(overrides: Partial<FindingEntry> & { id: string }): FindingEntry {
  return {
    ruleId: 'no-large-functions',
    filePath: 'src/test.ts',
    severity: 'warning',
    confidence: 'high',
    category: 'complexity',
    ...overrides,
  };
}

let findingCounter = 0;
beforeEach(() => { findingCounter = 0; });

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  findingCounter++;
  return {
    id: `f-${findingCounter}`,
    ruleId: 'no-large-functions',
    severity: 'warning' as Severity,
    confidence: 'high' as Confidence,
    title: 'Test',
    message: 'Test finding',
    filePath: 'src/test.ts',
    range: { startLine: 1, startColumn: 1, endLine: 10, endColumn: 1 },
    ...overrides,
  };
}

function makeResult(findings: Finding[]): FindingsResult {
  const bySeverity: Record<Severity, number> = { error: 0, warning: 0, info: 0, hint: 0 };
  const byRule: Record<string, number> = {};
  const files = new Set<string>();
  for (const f of findings) {
    bySeverity[f.severity]++;
    byRule[f.ruleId] = (byRule[f.ruleId] ?? 0) + 1;
    files.add(f.filePath);
  }
  return {
    findings,
    summary: { total: findings.length, bySeverity, byRule, filesAnalyzed: files.size || 1, filesWithIssues: files.size },
    scannedFiles: [...files],
    timestamp: new Date().toISOString(),
    analyzedPath: '/test',
  };
}

// ---------------------------------------------------------------------------
// NeighborhoodClusteringStrategy
// ---------------------------------------------------------------------------

describe('NeighborhoodClusteringStrategy', () => {
  it('merges findings on two symbols that call each other', () => {
    const g = new SymbolGraph();
    const a = makeSym({ id: 'src/test.ts::function::parse', name: 'parse', filePath: 'src/test.ts' });
    const b = makeSym({ id: 'src/test.ts::function::validate', name: 'validate', filePath: 'src/test.ts' });
    g.addSymbol(a);
    g.addSymbol(b);
    g.addCallEdge(a.id, b.id);

    const idx = SymbolIndex.fromGraph(g);
    const strategy = new NeighborhoodClusteringStrategy(idx);

    const entries: FindingEntry[] = [
      makeEntry({ id: 'f1', symbolName: 'parse', filePath: 'src/test.ts' }),
      makeEntry({ id: 'f2', symbolName: 'parse', filePath: 'src/test.ts', ruleId: 'no-deep-nesting' }),
      makeEntry({ id: 'f3', symbolName: 'validate', filePath: 'src/test.ts' }),
      makeEntry({ id: 'f4', symbolName: 'validate', filePath: 'src/test.ts', ruleId: 'max-params' }),
    ];

    const clusters = strategy.cluster(entries);

    // Both symbols are related → merged into ONE cluster
    expect(clusters).toHaveLength(1);
    expect(clusters[0].findingIds).toHaveLength(4);
    expect(clusters[0].scope.type).toBe('symbol');
    // Cluster identifier should mention both symbols
    expect(clusters[0].scope.identifier).toContain('parse');
    expect(clusters[0].scope.identifier).toContain('validate');
  });

  it('keeps unrelated symbols as separate clusters', () => {
    const g = new SymbolGraph();
    const a = makeSym({ id: 'src/test.ts::function::alpha', name: 'alpha', filePath: 'src/test.ts' });
    const b = makeSym({ id: 'src/test.ts::function::beta', name: 'beta', filePath: 'src/test.ts' });
    g.addSymbol(a);
    g.addSymbol(b);
    // No call edges between them

    const idx = SymbolIndex.fromGraph(g);
    const strategy = new NeighborhoodClusteringStrategy(idx);

    const entries: FindingEntry[] = [
      makeEntry({ id: 'f1', symbolName: 'alpha', filePath: 'src/test.ts' }),
      makeEntry({ id: 'f2', symbolName: 'alpha', filePath: 'src/test.ts', ruleId: 'no-deep-nesting' }),
      makeEntry({ id: 'f3', symbolName: 'beta', filePath: 'src/test.ts' }),
      makeEntry({ id: 'f4', symbolName: 'beta', filePath: 'src/test.ts', ruleId: 'max-params' }),
    ];

    const clusters = strategy.cluster(entries);

    // Two separate clusters (no merging)
    expect(clusters).toHaveLength(2);
    expect(clusters[0].findingIds).toHaveLength(2);
    expect(clusters[1].findingIds).toHaveLength(2);
  });

  it('merges sibling methods in the same class', () => {
    const g = new SymbolGraph();
    const cls = makeSym({ id: 'src/svc.ts::class::Svc', name: 'Svc', kind: 'class', filePath: 'src/svc.ts' });
    const m1 = makeSym({
      id: 'src/svc.ts::method::Svc.process', name: 'process', qualifiedName: 'Svc.process',
      kind: 'method', filePath: 'src/svc.ts', containerId: cls.id,
    });
    const m2 = makeSym({
      id: 'src/svc.ts::method::Svc.validate', name: 'validate', qualifiedName: 'Svc.validate',
      kind: 'method', filePath: 'src/svc.ts', containerId: cls.id,
    });
    g.addSymbol(cls);
    g.addSymbol(m1);
    g.addSymbol(m2);

    const idx = SymbolIndex.fromGraph(g);
    const strategy = new NeighborhoodClusteringStrategy(idx);

    const entries: FindingEntry[] = [
      makeEntry({ id: 'f1', symbolName: 'process', filePath: 'src/svc.ts' }),
      makeEntry({ id: 'f2', symbolName: 'process', filePath: 'src/svc.ts', ruleId: 'no-deep-nesting' }),
      makeEntry({ id: 'f3', symbolName: 'validate', filePath: 'src/svc.ts' }),
      makeEntry({ id: 'f4', symbolName: 'validate', filePath: 'src/svc.ts', ruleId: 'max-params' }),
    ];

    const clusters = strategy.cluster(entries);

    // Siblings → merged
    expect(clusters).toHaveLength(1);
    expect(clusters[0].findingIds).toHaveLength(4);
  });

  it('attaches relationship metadata to merged clusters', () => {
    const g = new SymbolGraph();
    const a = makeSym({ id: 'src/t.ts::function::a', name: 'a', filePath: 'src/t.ts' });
    const b = makeSym({ id: 'src/t.ts::function::b', name: 'b', filePath: 'src/t.ts' });
    g.addSymbol(a);
    g.addSymbol(b);
    g.addCallEdge(a.id, b.id);

    const idx = SymbolIndex.fromGraph(g);
    const strategy = new NeighborhoodClusteringStrategy(idx);

    const entries: FindingEntry[] = [
      makeEntry({ id: 'f1', symbolName: 'a', filePath: 'src/t.ts' }),
      makeEntry({ id: 'f2', symbolName: 'a', filePath: 'src/t.ts', ruleId: 'no-deep-nesting' }),
      makeEntry({ id: 'f3', symbolName: 'b', filePath: 'src/t.ts' }),
      makeEntry({ id: 'f4', symbolName: 'b', filePath: 'src/t.ts', ruleId: 'max-params' }),
    ];

    const clusters = strategy.cluster(entries);
    expect(clusters).toHaveLength(1);

    const rels = clusters[0].metadata['symbolRelationships'] as string[];
    expect(rels).toBeDefined();
    expect(rels.length).toBeGreaterThan(0);
    expect(rels[0]).toContain('calls');
  });

  it('drops single-finding symbol groups', () => {
    const g = new SymbolGraph();
    const a = makeSym({ id: 'src/t.ts::function::solo', name: 'solo', filePath: 'src/t.ts' });
    g.addSymbol(a);

    const idx = SymbolIndex.fromGraph(g);
    const strategy = new NeighborhoodClusteringStrategy(idx);

    const entries: FindingEntry[] = [
      makeEntry({ id: 'f1', symbolName: 'solo', filePath: 'src/t.ts' }),
    ];

    // Single finding → no cluster (threshold is 2)
    const clusters = strategy.cluster(entries);
    expect(clusters).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Integration: createRefactorPlan with symbolIndex
// ---------------------------------------------------------------------------

describe('createRefactorPlan with symbolIndex', () => {
  it('produces plan items with symbol-relationship rationales', () => {
    const g = new SymbolGraph();
    const a = makeSym({ id: 'src/app.ts::function::processData', name: 'processData', filePath: 'src/app.ts' });
    const b = makeSym({ id: 'src/app.ts::function::validateData', name: 'validateData', filePath: 'src/app.ts' });
    g.addSymbol(a);
    g.addSymbol(b);
    g.addCallEdge(a.id, b.id);

    const symbolIndex = SymbolIndex.fromGraph(g);

    const findings: Finding[] = [
      makeFinding({ filePath: 'src/app.ts', symbolName: 'processData', ruleId: 'no-large-functions' }),
      makeFinding({ filePath: 'src/app.ts', symbolName: 'processData', ruleId: 'no-deep-nesting' }),
      makeFinding({ filePath: 'src/app.ts', symbolName: 'validateData', ruleId: 'max-params' }),
      makeFinding({ filePath: 'src/app.ts', symbolName: 'validateData', ruleId: 'no-large-functions' }),
    ];

    const result = makeResult(findings);
    const plan = createRefactorPlan(result, { symbolIndex });

    // Should have at least one plan item that mentions structural relationships
    const neighborhoodItem = plan.items.find(
      (item) => item.rationale.includes('structurally related'),
    );
    expect(neighborhoodItem).toBeDefined();
    expect(neighborhoodItem!.rationale).toContain('calls');
  });

  it('still works without symbolIndex (backward compatible)', () => {
    const findings: Finding[] = [
      makeFinding({ filePath: 'src/app.ts', symbolName: 'fn1' }),
      makeFinding({ filePath: 'src/app.ts', symbolName: 'fn1', ruleId: 'no-deep-nesting' }),
    ];

    const result = makeResult(findings);
    const plan = createRefactorPlan(result);

    // Should still produce plan items, just without symbol-aware clustering
    expect(plan.items.length).toBeGreaterThan(0);
  });

  it('handles files with no discovered symbols gracefully', () => {
    const g = new SymbolGraph();
    // Empty graph — no symbols at all
    const symbolIndex = SymbolIndex.fromGraph(g);

    const findings: Finding[] = [
      makeFinding({ filePath: 'src/app.ts', symbolName: 'unknown' }),
      makeFinding({ filePath: 'src/app.ts', symbolName: 'unknown', ruleId: 'no-deep-nesting' }),
    ];

    const result = makeResult(findings);
    // Should not throw and should still produce file-level clusters
    const plan = createRefactorPlan(result, { symbolIndex });
    expect(plan.items.length).toBeGreaterThan(0);
  });
});
