/**
 * Tests for root-cause inference patterns.
 */

import { describe, it, expect } from 'vitest';
import { inferRootCause, builtInPatterns, buildPreciseRuleCounts } from '../../src/planner/inference.js';
import type { FindingCluster } from '../../src/planner/types.js';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

function makeCluster(overrides: Partial<FindingCluster> = {}): FindingCluster {
  return {
    key: 'test-cluster',
    scope: { type: 'file', identifier: 'src/test.ts' },
    findingIds: ['f1', 'f2'],
    ruleIds: ['no-large-functions'],
    categories: ['complexity'],
    maxSeverity: 'warning',
    metadata: {},
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Inference pattern matching
// ---------------------------------------------------------------------------

describe('inferRootCause', () => {
  it('matches complexity-entanglement when large-functions + mixed-abstraction', () => {
    const cluster = makeCluster({
      ruleIds: ['no-large-functions', 'mixed-abstraction-levels'],
      findingIds: ['f1', 'f2', 'f3', 'f4'],
    });

    const { pattern, result } = inferRootCause(cluster);

    expect(pattern.name).toBe('complexity-entanglement');
    expect(result.rationale).toContain('orchestration');
    expect(result.steps.length).toBeGreaterThan(2);
    expect(result.confidence).toBeGreaterThan(0.7);
    expect(result.impact).toBe('high');
  });

  it('matches flag-driven-branching for boolean-trap + nesting', () => {
    const cluster = makeCluster({
      ruleIds: ['boolean-parameter-trap', 'no-deep-nesting'],
      findingIds: ['f1', 'f2', 'f3'],
    });

    const { pattern, result } = inferRootCause(cluster);

    expect(pattern.name).toBe('flag-driven-branching');
    expect(result.rationale).toContain('flag');
    expect(result.rationale).toContain('Boolean');
    expect(result.steps.length).toBeGreaterThan(2);
  });

  it('matches inconsistent-error-strategy', () => {
    const cluster = makeCluster({
      ruleIds: ['inconsistent-error-handling'],
      findingIds: ['f1', 'f2'],
    });

    const { pattern, result } = inferRootCause(cluster);

    expect(pattern.name).toBe('inconsistent-error-strategy');
    expect(result.rationale).toContain('inconsistent');
    expect(result.steps.some((s) => s.toLowerCase().includes('error'))).toBe(true);
  });

  it('matches god-module-decomposition', () => {
    const cluster = makeCluster({
      ruleIds: ['god-module', 'no-large-functions'],
      findingIds: ['f1', 'f2', 'f3'],
    });

    const { pattern, result } = inferRootCause(cluster);

    expect(pattern.name).toBe('god-module-decomposition');
    expect(result.rationale).toContain('god module');
    expect(result.impact).toBe('high');
  });

  it('matches switch-polymorphism', () => {
    const cluster = makeCluster({
      ruleIds: ['switch-wants-polymorphism'],
      findingIds: ['f1', 'f2'],
    });

    const { pattern, result } = inferRootCause(cluster);

    expect(pattern.name).toBe('switch-polymorphism');
    expect(result.rationale).toContain('polymorphic');
  });

  it('matches accumulated-complexity for 3+ complexity rules', () => {
    const cluster = makeCluster({
      ruleIds: ['no-large-functions', 'no-deep-nesting', 'max-params', 'prefer-early-return'],
      findingIds: ['f1', 'f2', 'f3', 'f4', 'f5'],
    });

    const { pattern, result } = inferRootCause(cluster);

    expect(pattern.name).toBe('accumulated-complexity');
    expect(result.rationale).toContain('complexity');
    expect(result.impact).toBe('high');
  });

  it('matches early-return-nesting for prefer-early-return + deep-nesting', () => {
    const cluster = makeCluster({
      ruleIds: ['prefer-early-return', 'no-deep-nesting'],
      findingIds: ['f1', 'f2'],
    });

    const { pattern, result } = inferRootCause(cluster);

    expect(pattern.name).toBe('early-return-nesting');
    expect(result.rationale).toContain('early return');
  });

  it('falls back to generic-cluster for unknown rules', () => {
    const cluster = makeCluster({
      ruleIds: ['some-future-rule'],
      findingIds: ['f1'],
    });

    const { pattern, result } = inferRootCause(cluster);

    expect(pattern.name).toBe('generic-cluster');
    expect(result.confidence).toBeLessThanOrEqual(0.5);
  });

  it('different rule combinations produce different rationales', () => {
    const complexCluster = makeCluster({
      ruleIds: ['no-large-functions', 'mixed-abstraction-levels'],
      findingIds: ['f1', 'f2'],
    });

    const errorCluster = makeCluster({
      ruleIds: ['inconsistent-error-handling'],
      findingIds: ['f3'],
    });

    const { result: complexResult } = inferRootCause(complexCluster);
    const { result: errorResult } = inferRootCause(errorCluster);

    expect(complexResult.rationale).not.toBe(errorResult.rationale);
    expect(complexResult.steps).not.toEqual(errorResult.steps);
  });
});

// ---------------------------------------------------------------------------
// buildPreciseRuleCounts
// ---------------------------------------------------------------------------

describe('buildPreciseRuleCounts', () => {
  it('produces accurate counts from entries', () => {
    const cluster = makeCluster({
      findingIds: ['f1', 'f2', 'f3'],
    });

    const entries = new Map([
      ['f1', { ruleId: 'no-large-functions' }],
      ['f2', { ruleId: 'no-large-functions' }],
      ['f3', { ruleId: 'max-params' }],
    ]);

    const counts = buildPreciseRuleCounts(cluster, entries);

    expect(counts['no-large-functions']).toBe(2);
    expect(counts['max-params']).toBe(1);
  });
});
