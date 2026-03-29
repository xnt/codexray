/**
 * Tests for finding clustering strategies.
 */

import { describe, it, expect } from 'vitest';
import {
  FileClusteringStrategy,
  SymbolClusteringStrategy,
  CategoryClusteringStrategy,
  deduplicateClusters,
  defaultStrategies,
} from '../../src/planner/clustering.js';
import type { FindingEntry } from '../../src/planner/types.js';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

function entry(overrides: Partial<FindingEntry> & { id: string }): FindingEntry {
  return {
    ruleId: 'no-large-functions',
    filePath: 'src/foo.ts',
    severity: 'warning',
    confidence: 'high',
    category: 'complexity',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// FileClusteringStrategy
// ---------------------------------------------------------------------------

describe('FileClusteringStrategy', () => {
  const strategy = new FileClusteringStrategy();

  it('groups findings by file path', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/a.ts' }),
      entry({ id: 'f2', filePath: 'src/a.ts', ruleId: 'max-params' }),
      entry({ id: 'f3', filePath: 'src/b.ts' }),
    ];

    const clusters = strategy.cluster(entries);

    expect(clusters).toHaveLength(2);

    const aCluster = clusters.find((c) => c.scope.identifier === 'src/a.ts');
    expect(aCluster).toBeDefined();
    expect(aCluster!.findingIds).toEqual(['f1', 'f2']);
    expect(aCluster!.ruleIds).toContain('no-large-functions');
    expect(aCluster!.ruleIds).toContain('max-params');
    expect(aCluster!.scope.type).toBe('file');

    const bCluster = clusters.find((c) => c.scope.identifier === 'src/b.ts');
    expect(bCluster).toBeDefined();
    expect(bCluster!.findingIds).toEqual(['f3']);
  });

  it('multiple findings in the same file produce ONE cluster', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/parser.ts', ruleId: 'no-large-functions' }),
      entry({ id: 'f2', filePath: 'src/parser.ts', ruleId: 'no-deep-nesting' }),
      entry({ id: 'f3', filePath: 'src/parser.ts', ruleId: 'max-params' }),
      entry({ id: 'f4', filePath: 'src/parser.ts', ruleId: 'mixed-abstraction-levels' }),
    ];

    const clusters = strategy.cluster(entries);

    expect(clusters).toHaveLength(1);
    expect(clusters[0].findingIds).toHaveLength(4);
  });

  it('calculates maxSeverity correctly', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/a.ts', severity: 'info' }),
      entry({ id: 'f2', filePath: 'src/a.ts', severity: 'error' }),
      entry({ id: 'f3', filePath: 'src/a.ts', severity: 'warning' }),
    ];

    const clusters = strategy.cluster(entries);
    expect(clusters[0].maxSeverity).toBe('error');
  });

  it('returns empty array for empty input', () => {
    expect(strategy.cluster([])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// SymbolClusteringStrategy
// ---------------------------------------------------------------------------

describe('SymbolClusteringStrategy', () => {
  const strategy = new SymbolClusteringStrategy();

  it('groups findings by file+symbol when symbolName is present', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/a.ts', symbolName: 'processData', ruleId: 'no-large-functions' }),
      entry({ id: 'f2', filePath: 'src/a.ts', symbolName: 'processData', ruleId: 'no-deep-nesting' }),
      entry({ id: 'f3', filePath: 'src/a.ts', symbolName: 'validate' }),
    ];

    const clusters = strategy.cluster(entries);

    // Only processData has 2+ findings → only one symbol cluster
    expect(clusters).toHaveLength(1);
    expect(clusters[0].findingIds).toEqual(['f1', 'f2']);
    expect(clusters[0].scope.type).toBe('symbol');
    expect(clusters[0].scope.identifier).toContain('processData');
  });

  it('ignores findings without symbolName', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/a.ts' }), // no symbol
      entry({ id: 'f2', filePath: 'src/a.ts' }), // no symbol
    ];

    const clusters = strategy.cluster(entries);
    expect(clusters).toHaveLength(0);
  });

  it('requires at least 2 findings per symbol to create a cluster', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/a.ts', symbolName: 'solo' }),
    ];

    const clusters = strategy.cluster(entries);
    expect(clusters).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// CategoryClusteringStrategy
// ---------------------------------------------------------------------------

describe('CategoryClusteringStrategy', () => {
  const strategy = new CategoryClusteringStrategy();

  it('creates cross-file category clusters when thresholds are met', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/a.ts', category: 'complexity' }),
      entry({ id: 'f2', filePath: 'src/b.ts', category: 'complexity' }),
      entry({ id: 'f3', filePath: 'src/c.ts', category: 'complexity' }),
    ];

    const clusters = strategy.cluster(entries);

    expect(clusters).toHaveLength(1);
    expect(clusters[0].scope.type).toBe('repository');
    expect(clusters[0].scope.identifier).toContain('complexity');
    expect(clusters[0].findingIds).toHaveLength(3);
  });

  it('does not create cluster when less than 3 findings', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/a.ts', category: 'style' }),
      entry({ id: 'f2', filePath: 'src/b.ts', category: 'style' }),
    ];

    const clusters = strategy.cluster(entries);
    expect(clusters).toHaveLength(0);
  });

  it('does not create cluster when all findings in same file', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/a.ts', category: 'correctness' }),
      entry({ id: 'f2', filePath: 'src/a.ts', category: 'correctness' }),
      entry({ id: 'f3', filePath: 'src/a.ts', category: 'correctness' }),
    ];

    const clusters = strategy.cluster(entries);
    // Only 1 distinct file, needs >= 2
    expect(clusters).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Deduplication
// ---------------------------------------------------------------------------

describe('deduplicateClusters', () => {
  it('removes file-cluster findings already covered by symbol clusters', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/a.ts', symbolName: 'processData' }),
      entry({ id: 'f2', filePath: 'src/a.ts', symbolName: 'processData' }),
      entry({ id: 'f3', filePath: 'src/a.ts' }), // no symbol
    ];

    const strategies = defaultStrategies();
    const allClusters = strategies.flatMap((s) => s.cluster(entries));
    const deduped = deduplicateClusters(allClusters);

    // Symbol cluster for processData: f1, f2
    // File cluster for src/a.ts should only contain f3 (f1, f2 covered by symbol)
    const symbolCluster = deduped.find((c) => c.scope.type === 'symbol');
    const fileCluster = deduped.find((c) => c.scope.type === 'file');

    expect(symbolCluster).toBeDefined();
    expect(symbolCluster!.findingIds).toEqual(['f1', 'f2']);

    expect(fileCluster).toBeDefined();
    expect(fileCluster!.findingIds).toEqual(['f3']);
  });

  it('keeps category clusters even when findings overlap', () => {
    const entries: FindingEntry[] = [
      entry({ id: 'f1', filePath: 'src/a.ts', category: 'complexity' }),
      entry({ id: 'f2', filePath: 'src/b.ts', category: 'complexity' }),
      entry({ id: 'f3', filePath: 'src/c.ts', category: 'complexity' }),
    ];

    const strategies = defaultStrategies();
    const allClusters = strategies.flatMap((s) => s.cluster(entries));
    const deduped = deduplicateClusters(allClusters);

    // Should have 3 file clusters + 1 category cluster
    const fileClusters = deduped.filter((c) => c.scope.type === 'file');
    const categoryClusters = deduped.filter((c) => c.scope.type === 'repository');

    expect(fileClusters).toHaveLength(3);
    expect(categoryClusters).toHaveLength(1);
  });
});
