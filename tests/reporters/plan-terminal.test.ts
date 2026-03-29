/**
 * Tests for the plan-terminal reporter.
 */

import { describe, it, expect } from 'vitest';
import { formatPlanTerminal } from '../../src/reporters/plan-terminal.js';
import type { RefactorPlan, PlanItem } from '../../src/planner/types.js';

// Strip ANSI colour codes for assertion readability
function strip(s: string): string {
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}

function makePlanItem(overrides: Partial<PlanItem> = {}): PlanItem {
  return {
    id: 'item-1',
    title: 'Simplify parser.ts complexity',
    scope: { type: 'file', identifier: 'src/parser.ts' },
    contributingFindings: ['f-1', 'f-2'],
    rationale: 'This file mixes low-level parsing with high-level orchestration logic, making it hard to maintain.',
    proposedSteps: ['Extract helper functions', 'Separate concerns', 'Add unit tests'],
    estimatedImpact: 'high',
    estimatedEffort: 'medium',
    confidence: 0.85,
    priority: 7.5,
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

describe('plan-terminal reporter', () => {
  it('renders the header box', () => {
    const out = strip(formatPlanTerminal(makePlan()));
    expect(out).toContain('Codexray Refactor Plan');
  });

  it('renders summary section with counts', () => {
    const out = strip(formatPlanTerminal(makePlan()));
    expect(out).toContain('Plan items: 1');
    expect(out).toContain('Findings considered: 2');
  });

  it('renders plan item title and index', () => {
    const out = strip(formatPlanTerminal(makePlan()));
    expect(out).toContain('#1');
    expect(out).toContain('Simplify parser.ts complexity');
  });

  it('renders impact, effort, priority, and confidence', () => {
    const out = strip(formatPlanTerminal(makePlan()));
    expect(out).toContain('Impact: HIGH');
    expect(out).toContain('Effort: medium');
    expect(out).toContain('Priority: 7.5');
    expect(out).toContain('85%');
  });

  it('renders scope information', () => {
    const out = strip(formatPlanTerminal(makePlan()));
    expect(out).toContain('file');
    expect(out).toContain('src/parser.ts');
  });

  it('renders rationale in verbose mode', () => {
    const out = strip(formatPlanTerminal(makePlan(), { verbose: true }));
    expect(out).toContain('Why:');
    expect(out).toContain('low-level parsing');
  });

  it('renders proposed steps in verbose mode', () => {
    const out = strip(formatPlanTerminal(makePlan(), { verbose: true }));
    expect(out).toContain('Steps:');
    expect(out).toContain('1.');
    expect(out).toContain('Extract helper functions');
  });

  it('hides rationale and steps in non-verbose mode', () => {
    const out = strip(formatPlanTerminal(makePlan(), { verbose: false }));
    expect(out).not.toContain('Why:');
    expect(out).not.toContain('Steps:');
  });

  it('respects maxItems option', () => {
    const items = [
      makePlanItem({ id: 'a', title: 'Item A' }),
      makePlanItem({ id: 'b', title: 'Item B' }),
      makePlanItem({ id: 'c', title: 'Item C' }),
    ];
    const out = strip(formatPlanTerminal(makePlan(items), { maxItems: 1 }));
    expect(out).toContain('Item A');
    expect(out).not.toContain('Item B');
    expect(out).toContain('and 2 more plan items');
  });

  it('shows healthy message for empty plan', () => {
    const out = strip(formatPlanTerminal(makePlan([])));
    expect(out).toContain('No refactoring recommendations');
    expect(out).toContain('healthy');
  });

  it('renders footer attribution', () => {
    const out = strip(formatPlanTerminal(makePlan()));
    expect(out).toContain('Codexray');
    expect(out).toContain('Vicente Plata');
  });

  it('renders all scope icon types', () => {
    for (const scopeType of ['repository', 'module', 'file', 'symbol'] as const) {
      const item = makePlanItem({ scope: { type: scopeType, identifier: 'test' } });
      const out = formatPlanTerminal(makePlan([item]));
      // Should not throw and should produce output
      expect(out.length).toBeGreaterThan(0);
    }
  });
});
