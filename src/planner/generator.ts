/**
 * Plan item generator for the refactor planner.
 *
 * Transforms FindingClusters into PlanItems by running inference,
 * computing priority, and assembling the final plan item structure.
 */

import type {
  FindingCluster,
  FindingEntry,
  InferencePattern,
  PlanItem,
} from './types.js';
import { inferRootCause, buildPreciseRuleCounts, builtInPatterns } from './inference.js';
import { computePriority, estimateImpact, estimateEffort } from './priority.js';

// ---------------------------------------------------------------------------
// Title generation
// ---------------------------------------------------------------------------

/** Category labels for human-readable titles */
const CATEGORY_LABELS: Record<string, string> = {
  complexity: 'complexity',
  maintainability: 'maintainability',
  style: 'style',
  correctness: 'correctness',
  architecture: 'architecture',
};

function generateTitle(
  cluster: FindingCluster,
  patternLabel: string,
): string {
  const { scope } = cluster;

  switch (scope.type) {
    case 'symbol': {
      // "Simplify processData (parser.ts) — Complexity Entanglement"
      return `Refactor ${scope.identifier} — ${patternLabel}`;
    }
    case 'file': {
      const fileName = scope.identifier.split('/').pop() ?? scope.identifier;
      const catLabel =
        cluster.categories.length === 1
          ? CATEGORY_LABELS[cluster.categories[0]] ?? cluster.categories[0]
          : 'code health';
      return `Improve ${fileName} ${catLabel} — ${patternLabel}`;
    }
    case 'repository':
    case 'module': {
      return `Address ${scope.identifier} — ${patternLabel}`;
    }
    default:
      return `Refactor plan item — ${patternLabel}`;
  }
}

// ---------------------------------------------------------------------------
// Deterministic ID generation
// ---------------------------------------------------------------------------

function generateStableId(cluster: FindingCluster): string {
  // Use the cluster key which is already deterministic
  return `plan-${cluster.key.replace(/[^a-zA-Z0-9-]/g, '-')}`;
}

// ---------------------------------------------------------------------------
// Confidence calculation
// ---------------------------------------------------------------------------

/** Combine the inference confidence with finding-level confidence signals */
function computeConfidence(
  cluster: FindingCluster,
  inferenceConfidence: number,
  entries: Map<string, FindingEntry>,
): number {
  // Start with inference confidence
  let confidence = inferenceConfidence;

  // Boost if most findings are high confidence
  const clusterEntries = cluster.findingIds
    .map((id) => entries.get(id))
    .filter((e): e is FindingEntry => e !== undefined);

  if (clusterEntries.length > 0) {
    const highConfCount = clusterEntries.filter((e) => e.confidence === 'high').length;
    const highRatio = highConfCount / clusterEntries.length;
    // Boost up to 0.1 if all findings are high confidence
    confidence = Math.min(1, confidence + highRatio * 0.1);
  }

  return Math.round(confidence * 100) / 100; // round to 2 decimals
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface GeneratorOptions {
  /** Custom inference patterns (defaults to built-in) */
  patterns?: InferencePattern[];
}

/**
 * Generate a PlanItem from a FindingCluster.
 */
export function generatePlanItem(
  cluster: FindingCluster,
  entries: Map<string, FindingEntry>,
  options: GeneratorOptions = {},
): PlanItem {
  const patterns = options.patterns ?? builtInPatterns();

  // Build precise rule counts from the original entries
  const ruleCounts = buildPreciseRuleCounts(cluster, entries);

  // Run inference to get the best pattern match
  const { pattern, result: inference } = inferRootCause(
    { ...cluster, metadata: { ...cluster.metadata, ruleCounts } },
    patterns,
  );

  // Compute priority
  const priority = computePriority({
    cluster,
    ruleCounts,
    inferredImpact: inference.impact,
  });

  // Estimate impact & effort
  const impact = estimateImpact(cluster, inference.impact);
  const effort = estimateEffort(cluster);

  // Compute confidence
  const confidence = computeConfidence(cluster, inference.confidence, entries);

  // Enrich rationale with symbol relationship info when available
  let rationale = inference.rationale;
  const symbolRelationships = cluster.metadata['symbolRelationships'] as string[] | undefined;
  if (symbolRelationships && symbolRelationships.length > 0) {
    const relSummary = symbolRelationships.join('; ');
    rationale += ` These symbols are structurally related: ${relSummary}.`;
  }

  return {
    id: generateStableId(cluster),
    title: generateTitle(cluster, pattern.label),
    scope: cluster.scope,
    contributingFindings: [...cluster.findingIds],
    rationale,
    proposedSteps: inference.steps,
    estimatedImpact: impact,
    estimatedEffort: effort,
    confidence,
    priority,
  };
}

/**
 * Generate PlanItems for all clusters, sorted by descending priority.
 */
export function generatePlanItems(
  clusters: FindingCluster[],
  entries: Map<string, FindingEntry>,
  options: GeneratorOptions = {},
): PlanItem[] {
  const items = clusters.map((c) => generatePlanItem(c, entries, options));

  // Sort by priority descending, then by id for stability
  items.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.id.localeCompare(b.id);
  });

  return items;
}
