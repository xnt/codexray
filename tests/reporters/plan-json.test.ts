/**
 * Tests for the plan-json reporter.
 */

import { describe, it, expect } from 'vitest';
import { formatPlanJson } from '../../src/reporters/plan-json.js';
import type { RefactorPlan, PlanItem } from '../../src/planner/types.js';

function makePlanItem(overrides: Partial<PlanItem> = {}): PlanItem {
  return {
    id: 'item-1',
    title: 'Fix complexity in utils.ts',
    scope: { type: 'file', identifier: 'src/utils.ts' },
    contributingFindings: ['f-1'],
    rationale: 'High cyclomatic complexity.',
    proposedSteps: ['Extract functions', 'Add tests'],
    estimatedImpact: 'medium',
    estimatedEffort: 'low',
    confidence: 0.9,
    priority: 6.2,
    ...overrides,
  };
}

function makePlan(items: PlanItem[] = [makePlanItem()]): RefactorPlan {
  return {
    summary: {
      totalPlanItems: items.length,
      totalFindingsConsidered: items.reduce((n, i) => n + i.contributingFindings.length, 0),
      generatedAt: '2024-06-01T00:00:00.000Z',
    },
    items,
  };
}

describe('plan-json reporter', () => {
  it('produces valid JSON', () => {
    const json = formatPlanJson(makePlan());
    expect(() => JSON.parse(json)).not.toThrow();
  });

  it('includes version and attribution', () => {
    const parsed = JSON.parse(formatPlanJson(makePlan()));
    expect(parsed.version).toBe('1.0.0');
    expect(parsed.attribution).toContain('Codexray');
  });

  it('includes summary fields', () => {
    const parsed = JSON.parse(formatPlanJson(makePlan()));
    expect(parsed.summary.totalPlanItems).toBe(1);
    expect(parsed.summary.totalFindingsConsidered).toBe(1);
    expect(parsed.summary.generatedAt).toBeDefined();
  });

  it('includes plan items', () => {
    const parsed = JSON.parse(formatPlanJson(makePlan()));
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].title).toBe('Fix complexity in utils.ts');
    expect(parsed.items[0].scope.type).toBe('file');
  });

  it('produces pretty-printed output by default', () => {
    const json = formatPlanJson(makePlan());
    expect(json).toContain('\n');
    expect(json).toContain('  ');
  });

  it('produces compact output when pretty=false', () => {
    const json = formatPlanJson(makePlan(), { pretty: false });
    expect(json).not.toContain('\n');
  });

  it('handles empty plan', () => {
    const json = formatPlanJson(makePlan([]));
    const parsed = JSON.parse(json);
    expect(parsed.items).toHaveLength(0);
    expect(parsed.summary.totalPlanItems).toBe(0);
  });
});
