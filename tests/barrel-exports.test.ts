/**
 * Tests for barrel export files.
 *
 * These verify that every barrel index re-exports the expected public API
 * and that importing through the barrel doesn't crash.
 */

import { describe, it, expect } from 'vitest';

describe('barrel exports', () => {
  // ── planner/index.ts ────────────────────────────────────────────────
  it('planner/index re-exports core API', async () => {
    const mod = await import('../src/planner/index.js');
    expect(mod.createRefactorPlan).toBeTypeOf('function');
    expect(mod.defaultStrategies).toBeTypeOf('function');
    expect(mod.deduplicateClusters).toBeTypeOf('function');
    expect(mod.FileClusteringStrategy).toBeTypeOf('function');
    expect(mod.SymbolClusteringStrategy).toBeTypeOf('function');
    expect(mod.CategoryClusteringStrategy).toBeTypeOf('function');
    expect(mod.NeighborhoodClusteringStrategy).toBeTypeOf('function');
    expect(mod.builtInPatterns).toBeDefined();
    expect(mod.inferRootCause).toBeTypeOf('function');
    expect(mod.buildPreciseRuleCounts).toBeTypeOf('function');
    expect(mod.computePriority).toBeTypeOf('function');
    expect(mod.estimateImpact).toBeTypeOf('function');
    expect(mod.estimateEffort).toBeTypeOf('function');
    expect(mod.generatePlanItem).toBeTypeOf('function');
    expect(mod.generatePlanItems).toBeTypeOf('function');
  });

  // ── rating/index.ts ─────────────────────────────────────────────────
  it('rating/index re-exports core API', async () => {
    const mod = await import('../src/rating/index.js');
    expect(mod.calculateRating).toBeTypeOf('function');
    expect(mod.getGradeColor).toBeTypeOf('function');
    expect(mod.getGradeDescription).toBeTypeOf('function');
  });

  // ── reporters/index.ts ──────────────────────────────────────────────
  it('reporters/index re-exports all reporters', async () => {
    const mod = await import('../src/reporters/index.js');
    // Scan reporters
    expect(mod.formatTerminal).toBeTypeOf('function');
    expect(mod.printTerminal).toBeTypeOf('function');
    expect(mod.formatJson).toBeTypeOf('function');
    expect(mod.formatHtml).toBeTypeOf('function');
    // Plan reporters
    expect(mod.formatPlanTerminal).toBeTypeOf('function');
    expect(mod.printPlanTerminal).toBeTypeOf('function');
    expect(mod.formatPlanJson).toBeTypeOf('function');
    expect(mod.formatPlanHtml).toBeTypeOf('function');
    // Symbol reporters
    expect(mod.formatSymbolsTerminal).toBeTypeOf('function');
    expect(mod.printSymbolsTerminal).toBeTypeOf('function');
    expect(mod.formatSymbolsHtml).toBeTypeOf('function');
  });

  // ── symbols/index.ts ────────────────────────────────────────────────
  it('symbols/index re-exports core API', async () => {
    const mod = await import('../src/symbols/index.js');
    expect(mod.buildSymbolId).toBeTypeOf('function');
    expect(mod.discoverFileSymbols).toBeTypeOf('function');
    expect(mod.SymbolGraph).toBeTypeOf('function');
    expect(mod.SymbolIndex).toBeTypeOf('function');
  });

  // ── cli/commands/index.ts ───────────────────────────────────────────
  it('cli/commands/index re-exports all command factories', async () => {
    const mod = await import('../src/cli/commands/index.js');
    expect(mod.createScanCommand).toBeTypeOf('function');
    expect(mod.createFixCommand).toBeTypeOf('function');
    expect(mod.createReportCommand).toBeTypeOf('function');
    expect(mod.createExplainCommand).toBeTypeOf('function');
    expect(mod.createPlanCommand).toBeTypeOf('function');
    expect(mod.createSymbolsCommand).toBeTypeOf('function');
  });
});
