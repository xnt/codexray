/**
 * Integration tests for the RefactorPlanner.
 *
 * Verifies the full pipeline: findings → clustering → inference → plan items.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createRefactorPlan } from '../../src/planner/planner.js';
import type { FindingsResult, Finding, Severity, Confidence } from '../../src/findings/types.js';
import type { RefactorPlan } from '../../src/planner/types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let idCounter = 0;

beforeEach(() => {
  idCounter = 0;
});

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  idCounter++;
  return {
    id: `finding-${idCounter}`,
    ruleId: 'no-large-functions',
    severity: 'warning' as Severity,
    confidence: 'high' as Confidence,
    title: 'Test finding',
    message: 'A test finding',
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
    summary: {
      total: findings.length,
      bySeverity,
      byRule,
      filesAnalyzed: files.size || 1,
      filesWithIssues: files.size,
    },
    scannedFiles: [...files],
    timestamp: new Date().toISOString(),
    analyzedPath: '/test',
  };
}

// ---------------------------------------------------------------------------
// Core plan generation
// ---------------------------------------------------------------------------

describe('createRefactorPlan', () => {
  it('produces a valid RefactorPlan structure', () => {
    const result = makeResult([
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-large-functions' }),
      makeFinding({ filePath: 'src/a.ts', ruleId: 'max-params' }),
    ]);

    const plan = createRefactorPlan(result);

    expect(plan.summary).toBeDefined();
    expect(plan.summary.totalPlanItems).toBeGreaterThan(0);
    expect(plan.summary.totalFindingsConsidered).toBe(2);
    expect(plan.summary.generatedAt).toBeDefined();
    expect(plan.items).toBeDefined();
    expect(Array.isArray(plan.items)).toBe(true);
  });

  it('returns empty plan for no findings', () => {
    const result = makeResult([]);
    const plan = createRefactorPlan(result);

    expect(plan.summary.totalPlanItems).toBe(0);
    expect(plan.items).toHaveLength(0);
  });

  // =========================================================================
  // KEY REQUIREMENT: multiple findings in same file → ONE plan item (not many)
  // =========================================================================

  it('multiple findings in the same file produce ONE file-level plan item', () => {
    const result = makeResult([
      makeFinding({ filePath: 'src/parser.ts', ruleId: 'no-large-functions', symbolName: undefined }),
      makeFinding({ filePath: 'src/parser.ts', ruleId: 'no-deep-nesting', symbolName: undefined }),
      makeFinding({ filePath: 'src/parser.ts', ruleId: 'max-params', symbolName: undefined }),
      makeFinding({ filePath: 'src/parser.ts', ruleId: 'mixed-abstraction-levels', symbolName: undefined }),
    ]);

    const plan = createRefactorPlan(result);

    // Should have ONE file-scoped plan item, not 4
    const fileItems = plan.items.filter(
      (item) => item.scope.type === 'file' && item.scope.identifier === 'src/parser.ts',
    );
    expect(fileItems).toHaveLength(1);

    // That item should reference all 4 findings
    expect(fileItems[0].contributingFindings).toHaveLength(4);
  });

  it('single file with single finding still produces a plan item', () => {
    const result = makeResult([
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-large-functions' }),
    ]);

    const plan = createRefactorPlan(result);
    expect(plan.items.length).toBeGreaterThanOrEqual(1);
  });

  // =========================================================================
  // Different rule combinations → different rationales
  // =========================================================================

  it('different rule combinations produce different rationales', () => {
    // Scenario 1: complexity-entanglement
    const complexResult = makeResult([
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-large-functions' }),
      makeFinding({ filePath: 'src/a.ts', ruleId: 'mixed-abstraction-levels' }),
    ]);

    // Scenario 2: error handling
    const errorResult = makeResult([
      makeFinding({ filePath: 'src/b.ts', ruleId: 'inconsistent-error-handling' }),
    ]);

    const complexPlan = createRefactorPlan(complexResult);
    const errorPlan = createRefactorPlan(errorResult);

    const complexItem = complexPlan.items.find((i) => i.scope.identifier === 'src/a.ts');
    const errorItem = errorPlan.items.find((i) => i.scope.identifier === 'src/b.ts');

    expect(complexItem).toBeDefined();
    expect(errorItem).toBeDefined();
    expect(complexItem!.rationale).not.toBe(errorItem!.rationale);
  });

  // =========================================================================
  // Prioritization ordering
  // =========================================================================

  it('items are sorted by priority descending', () => {
    const result = makeResult([
      // High-priority: error severity + critical rule
      makeFinding({ filePath: 'src/critical.ts', ruleId: 'god-module', severity: 'error' }),
      makeFinding({ filePath: 'src/critical.ts', ruleId: 'no-large-functions', severity: 'error' }),
      // Low-priority: hint severity
      makeFinding({ filePath: 'src/minor.ts', ruleId: 'prefer-early-return', severity: 'hint' }),
    ]);

    const plan = createRefactorPlan(result);

    // Items should be sorted highest priority first
    for (let i = 1; i < plan.items.length; i++) {
      expect(plan.items[i - 1].priority).toBeGreaterThanOrEqual(plan.items[i].priority);
    }
  });

  it('prioritization is stable (deterministic)', () => {
    const findings = [
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-large-functions' }),
      makeFinding({ filePath: 'src/a.ts', ruleId: 'max-params' }),
      makeFinding({ filePath: 'src/b.ts', ruleId: 'no-deep-nesting' }),
    ];

    const result1 = makeResult(findings);
    const result2 = makeResult(findings);

    const plan1 = createRefactorPlan(result1);
    const plan2 = createRefactorPlan(result2);

    expect(plan1.items.map((i) => i.id)).toEqual(plan2.items.map((i) => i.id));
  });

  // =========================================================================
  // Plan item content quality
  // =========================================================================

  it('plan items have all required fields', () => {
    const result = makeResult([
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-large-functions' }),
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-deep-nesting' }),
    ]);

    const plan = createRefactorPlan(result);

    for (const item of plan.items) {
      expect(item.id).toBeDefined();
      expect(item.id.length).toBeGreaterThan(0);
      expect(item.title).toBeDefined();
      expect(item.title.length).toBeGreaterThan(0);
      expect(item.scope).toBeDefined();
      expect(['repository', 'module', 'file', 'symbol']).toContain(item.scope.type);
      expect(item.scope.identifier.length).toBeGreaterThan(0);
      expect(item.contributingFindings.length).toBeGreaterThan(0);
      expect(item.rationale.length).toBeGreaterThan(0);
      expect(item.proposedSteps.length).toBeGreaterThan(0);
      expect(['low', 'medium', 'high']).toContain(item.estimatedImpact);
      expect(['low', 'medium', 'high']).toContain(item.estimatedEffort);
      expect(item.confidence).toBeGreaterThanOrEqual(0);
      expect(item.confidence).toBeLessThanOrEqual(1);
      expect(item.priority).toBeGreaterThan(0);
    }
  });

  it('rationale synthesises multiple findings, not repeating messages', () => {
    const result = makeResult([
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-large-functions', message: 'Function too big' }),
      makeFinding({ filePath: 'src/a.ts', ruleId: 'mixed-abstraction-levels', message: 'Mixed abstractions' }),
    ]);

    const plan = createRefactorPlan(result);
    const item = plan.items.find((i) => i.scope.identifier === 'src/a.ts');

    // Rationale should NOT just repeat the finding messages
    expect(item!.rationale).not.toContain('Function too big');
    expect(item!.rationale).not.toContain('Mixed abstractions');
    // It should be a synthesised explanation
    expect(item!.rationale.length).toBeGreaterThan(50);
  });

  it('proposed steps form a coherent sequence, not single suggestions', () => {
    const result = makeResult([
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-large-functions' }),
      makeFinding({ filePath: 'src/a.ts', ruleId: 'mixed-abstraction-levels' }),
    ]);

    const plan = createRefactorPlan(result);
    const item = plan.items.find((i) => i.scope.identifier === 'src/a.ts');

    // Should have multiple steps (a sequence, not just one)
    expect(item!.proposedSteps.length).toBeGreaterThanOrEqual(3);
  });

  // =========================================================================
  // Symbol-level clustering
  // =========================================================================

  it('creates symbol-level plan items when findings share a symbolName', () => {
    const result = makeResult([
      makeFinding({ filePath: 'src/a.ts', symbolName: 'processData', ruleId: 'no-large-functions' }),
      makeFinding({ filePath: 'src/a.ts', symbolName: 'processData', ruleId: 'no-deep-nesting' }),
      makeFinding({ filePath: 'src/a.ts', ruleId: 'max-params' }), // no symbol
    ]);

    const plan = createRefactorPlan(result);

    const symbolItem = plan.items.find(
      (i) => i.scope.type === 'symbol' && i.scope.identifier.includes('processData'),
    );
    expect(symbolItem).toBeDefined();
    expect(symbolItem!.contributingFindings).toHaveLength(2);
  });

  // =========================================================================
  // Cross-file category clustering
  // =========================================================================

  it('creates repository-level plan item for cross-file patterns', () => {
    const result = makeResult([
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-large-functions', category: 'complexity' } as any),
      makeFinding({ filePath: 'src/b.ts', ruleId: 'no-large-functions', category: 'complexity' } as any),
      makeFinding({ filePath: 'src/c.ts', ruleId: 'no-large-functions', category: 'complexity' } as any),
    ]);

    const plan = createRefactorPlan(result);

    const repoItem = plan.items.find((i) => i.scope.type === 'repository');
    // Category cluster should exist since 3+ findings across 3 files
    expect(repoItem).toBeDefined();
  });

  // =========================================================================
  // Edge cases
  // =========================================================================

  it('handles single finding gracefully', () => {
    const result = makeResult([
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-large-functions' }),
    ]);

    const plan = createRefactorPlan(result);

    expect(plan.items.length).toBeGreaterThanOrEqual(1);
    expect(plan.items[0].contributingFindings).toHaveLength(1);
  });

  it('handles findings with mixed severities', () => {
    const result = makeResult([
      makeFinding({ filePath: 'src/a.ts', ruleId: 'no-large-functions', severity: 'error' }),
      makeFinding({ filePath: 'src/a.ts', ruleId: 'max-params', severity: 'hint' }),
    ]);

    const plan = createRefactorPlan(result);
    expect(plan.items.length).toBeGreaterThanOrEqual(1);
  });

  it('handles many files with few findings each', () => {
    const findings = Array.from({ length: 10 }, (_, i) =>
      makeFinding({ filePath: `src/file${i}.ts`, ruleId: 'no-large-functions' }),
    );

    const result = makeResult(findings);
    const plan = createRefactorPlan(result);

    // Should have roughly one plan item per file (plus potentially a category cluster)
    expect(plan.items.length).toBeGreaterThanOrEqual(10);
  });
});
