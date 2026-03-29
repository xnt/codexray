/**
 * Tests for priority scoring.
 */

import { describe, it, expect } from 'vitest';
import { computePriority, estimateImpact, estimateEffort } from '../../src/planner/priority.js';
import type { FindingCluster } from '../../src/planner/types.js';

function makeCluster(overrides: Partial<FindingCluster> = {}): FindingCluster {
  return {
    key: 'test',
    scope: { type: 'file', identifier: 'src/a.ts' },
    findingIds: ['f1', 'f2'],
    ruleIds: ['no-large-functions'],
    categories: ['complexity'],
    maxSeverity: 'warning',
    metadata: {},
    ...overrides,
  };
}

describe('computePriority', () => {
  it('higher severity produces higher priority', () => {
    const errorCluster = makeCluster({ maxSeverity: 'error' });
    const warningCluster = makeCluster({ maxSeverity: 'warning' });
    const hintCluster = makeCluster({ maxSeverity: 'hint' });

    const errorPriority = computePriority({ cluster: errorCluster, ruleCounts: { 'no-large-functions': 2 } });
    const warningPriority = computePriority({ cluster: warningCluster, ruleCounts: { 'no-large-functions': 2 } });
    const hintPriority = computePriority({ cluster: hintCluster, ruleCounts: { 'no-large-functions': 2 } });

    expect(errorPriority).toBeGreaterThan(warningPriority);
    expect(warningPriority).toBeGreaterThan(hintPriority);
  });

  it('more findings increase priority with diminishing returns', () => {
    const few = makeCluster({ findingIds: ['f1', 'f2'] });
    const many = makeCluster({ findingIds: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'] });

    const fewPriority = computePriority({ cluster: few, ruleCounts: { 'no-large-functions': 2 } });
    const manyPriority = computePriority({ cluster: many, ruleCounts: { 'no-large-functions': 8 } });

    expect(manyPriority).toBeGreaterThan(fewPriority);
    // Diminishing returns: not 4x more priority for 4x more findings
    const ratio = manyPriority / fewPriority;
    expect(ratio).toBeLessThan(4);
  });

  it('critical rules get a bonus', () => {
    const normal = makeCluster({ ruleIds: ['no-large-functions'] });
    const critical = makeCluster({ ruleIds: ['god-module'] });

    const normalPriority = computePriority({ cluster: normal, ruleCounts: { 'no-large-functions': 2 } });
    const criticalPriority = computePriority({ cluster: critical, ruleCounts: { 'god-module': 2 } });

    expect(criticalPriority).toBeGreaterThan(normalPriority);
  });

  it('inferred impact boosts priority', () => {
    const cluster = makeCluster();

    const noImpact = computePriority({ cluster, ruleCounts: { 'no-large-functions': 2 } });
    const highImpact = computePriority({ cluster, ruleCounts: { 'no-large-functions': 2 }, inferredImpact: 'high' });

    expect(highImpact).toBeGreaterThan(noImpact);
  });

  it('priority ordering is stable for identical inputs', () => {
    const cluster = makeCluster();
    const counts = { 'no-large-functions': 2 };

    const p1 = computePriority({ cluster, ruleCounts: counts });
    const p2 = computePriority({ cluster, ruleCounts: counts });

    expect(p1).toBe(p2);
  });
});

describe('estimateImpact', () => {
  it('returns high for critical rules', () => {
    const cluster = makeCluster({ ruleIds: ['god-module'] });
    expect(estimateImpact(cluster)).toBe('high');
  });

  it('returns high for error severity', () => {
    const cluster = makeCluster({ maxSeverity: 'error' });
    expect(estimateImpact(cluster)).toBe('high');
  });

  it('returns medium for warnings with moderate count', () => {
    const cluster = makeCluster({
      maxSeverity: 'warning',
      findingIds: ['f1', 'f2', 'f3'],
      ruleIds: ['no-large-functions'],
    });
    expect(estimateImpact(cluster)).toBe('medium');
  });

  it('returns low for hints with few findings', () => {
    const cluster = makeCluster({
      maxSeverity: 'hint',
      findingIds: ['f1'],
      ruleIds: ['prefer-early-return'],
    });
    expect(estimateImpact(cluster)).toBe('low');
  });
});

describe('estimateEffort', () => {
  it('returns high for repository-scope', () => {
    const cluster = makeCluster({
      scope: { type: 'repository', identifier: 'repo' },
    });
    expect(estimateEffort(cluster)).toBe('high');
  });

  it('returns low for small symbol-scope', () => {
    const cluster = makeCluster({
      scope: { type: 'symbol', identifier: 'fn' },
      findingIds: ['f1', 'f2'],
      ruleIds: ['no-large-functions'],
    });
    expect(estimateEffort(cluster)).toBe('low');
  });
});
