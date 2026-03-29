/**
 * RefactorPlanner — the main orchestrator for the refactor planning engine.
 *
 * Pipeline:
 *   FindingsResult → FindingEntry[] → Clustering → Deduplication
 *     → Inference + Generation → Prioritisation → RefactorPlan
 */

import type { Finding, FindingsResult } from '../findings/types.js';
import type { RuleCategory } from '../rules/types.js';
import { ruleRegistry } from '../rules/registry.js';
import type {
  ClusteringStrategy,
  FindingEntry,
  InferencePattern,
  RefactorPlan,
} from './types.js';
import { defaultStrategies, deduplicateClusters } from './clustering.js';
import { generatePlanItems } from './generator.js';

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface PlannerOptions {
  /** Custom clustering strategies (defaults to file + symbol + category) */
  strategies?: ClusteringStrategy[];

  /** Custom inference patterns (defaults to built-in) */
  patterns?: InferencePattern[];

  /**
   * Optional SymbolIndex for symbol-aware clustering.
   * When provided, the planner uses NeighborhoodClusteringStrategy
   * instead of basic SymbolClusteringStrategy.
   */
  symbolIndex?: import('../symbols/types.js').ISymbolIndex;
}

// ---------------------------------------------------------------------------
// Finding → FindingEntry conversion
// ---------------------------------------------------------------------------

/**
 * Convert raw findings into the lightweight FindingEntry view used by
 * the planner, enriching each with the rule category from the registry.
 */
function toFindingEntries(findings: Finding[]): FindingEntry[] {
  return findings.map((f) => {
    const rule = ruleRegistry.get(f.ruleId);
    const category: RuleCategory = rule?.ratingMetadata.category ?? 'maintainability';

    return {
      id: f.id,
      ruleId: f.ruleId,
      filePath: f.filePath,
      symbolName: f.symbolName,
      severity: f.severity,
      confidence: f.confidence,
      category,
    };
  });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Generate a RefactorPlan from analysis findings.
 *
 * This is the primary entry point of the planning engine.
 */
export function createRefactorPlan(
  findingsResult: FindingsResult,
  options: PlannerOptions = {},
): RefactorPlan {
  const { strategies, patterns, symbolIndex } = options;

  // 1. Convert findings to lightweight entries
  const entries = toFindingEntries(findingsResult.findings);

  // 2. Build a lookup map for later enrichment
  const entryMap = new Map<string, FindingEntry>();
  for (const e of entries) entryMap.set(e.id, e);

  // 3. Run all clustering strategies
  const strats = strategies ?? defaultStrategies(symbolIndex);
  const allClusters = strats.flatMap((s) => s.cluster(entries));

  // 4. Deduplicate / prune clusters
  const clusters = deduplicateClusters(allClusters);

  // 5. Generate plan items (includes inference, priority, effort/impact)
  const items = generatePlanItems(clusters, entryMap, { patterns });

  // 6. Assemble the plan
  return {
    summary: {
      totalPlanItems: items.length,
      totalFindingsConsidered: findingsResult.findings.length,
      generatedAt: new Date().toISOString(),
    },
    items,
  };
}
