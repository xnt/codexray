/**
 * Tests for the plan-html reporter.
 */

import { describe, it, expect } from 'vitest';
import { formatPlanHtml } from '../../src/reporters/plan-html.js';
import type { RefactorPlan, PlanItem } from '../../src/planner/types.js';

function makePlanItem(overrides: Partial<PlanItem> = {}): PlanItem {
  return {
    id: 'item-1',
    title: 'Reduce nesting in handler.ts',
    scope: { type: 'file', identifier: 'src/handler.ts' },
    contributingFindings: ['f-1', 'f-2'],
    rationale: 'Deeply nested code is difficult to follow.',
    proposedSteps: ['Use early returns', 'Extract guard clauses'],
    estimatedImpact: 'high',
    estimatedEffort: 'low',
    confidence: 0.75,
    priority: 8.0,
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

describe('plan-html reporter', () => {
  it('generates valid HTML document', () => {
    const html = formatPlanHtml(makePlan());
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<html');
    expect(html).toContain('</html>');
  });

  it('uses custom title', () => {
    const html = formatPlanHtml(makePlan(), { title: 'My Refactor Plan' });
    expect(html).toContain('<title>My Refactor Plan</title>');
    expect(html).toContain('My Refactor Plan');
  });

  it('includes summary statistics in header', () => {
    const html = formatPlanHtml(makePlan());
    expect(html).toContain('1 plan items');
    expect(html).toContain('2 findings considered');
  });

  it('renders plan item sections', () => {
    const html = formatPlanHtml(makePlan());
    expect(html).toContain('plan-item');
    expect(html).toContain('#1');
    expect(html).toContain('Reduce nesting in handler.ts');
  });

  it('renders impact and effort badges', () => {
    const html = formatPlanHtml(makePlan());
    expect(html).toContain('Impact: high');
    expect(html).toContain('Effort: low');
    expect(html).toContain('badge-high');
    expect(html).toContain('badge-low');
  });

  it('renders confidence bar', () => {
    const html = formatPlanHtml(makePlan());
    expect(html).toContain('confidence-bar');
    expect(html).toContain('75%');
  });

  it('renders rationale and steps', () => {
    const html = formatPlanHtml(makePlan());
    expect(html).toContain('Deeply nested code');
    expect(html).toContain('Use early returns');
    expect(html).toContain('Extract guard clauses');
  });

  it('shows healthy message for empty plan', () => {
    const html = formatPlanHtml(makePlan([]));
    expect(html).toContain('No refactoring recommendations');
    expect(html).toContain('healthy');
  });

  it('escapes HTML in item titles', () => {
    const item = makePlanItem({ title: '<script>alert("xss")</script>' });
    const html = formatPlanHtml(makePlan([item]));
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>alert');
  });

  it('renders footer with attribution', () => {
    const html = formatPlanHtml(makePlan());
    expect(html).toContain('Codexray');
    expect(html).toContain('Vicente Plata');
  });

  it('includes CSS styles', () => {
    const html = formatPlanHtml(makePlan());
    expect(html).toContain('<style>');
    expect(html).toContain('.plan-item');
    expect(html).toContain('.badge');
  });

  it('renders contributing findings count', () => {
    const html = formatPlanHtml(makePlan());
    expect(html).toContain('2 contributing finding(s)');
  });
});
