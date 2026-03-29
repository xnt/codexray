/**
 * Priority scoring for refactor plan items.
 *
 * Assigns a numeric priority to each cluster/plan item based on
 * severity, finding count (with diminishing returns), and
 * critical-rule presence.
 */

import type { FindingCluster, ImpactLevel, EffortLevel } from './types.js';

// ---------------------------------------------------------------------------
// Severity weights
// ---------------------------------------------------------------------------

const SEVERITY_SCORE: Record<string, number> = {
  error: 10,
  warning: 5,
  info: 2,
  hint: 1,
};

// ---------------------------------------------------------------------------
// Critical rules (architectural rules that deserve extra weight)
// ---------------------------------------------------------------------------

const CRITICAL_RULES = new Set([
  'god-module',
  'inconsistent-error-handling',
]);

// ---------------------------------------------------------------------------
// Priority calculation
// ---------------------------------------------------------------------------

export interface PriorityInput {
  cluster: FindingCluster;
  ruleCounts: Record<string, number>;
  inferredImpact?: ImpactLevel;
}

/**
 * Compute a priority score for a plan item.
 *
 * Formula:
 *   base = severityScore(maxSeverity)
 *   findingBonus = ln(1 + findingCount) * 3     (diminishing returns)
 *   ruleVariety  = distinctRules * 2
 *   criticalBonus = 10 per critical rule present
 *   impactBonus  = high:6, medium:3, low:0
 *   priority = base + findingBonus + ruleVariety + criticalBonus + impactBonus
 */
export function computePriority(input: PriorityInput): number {
  const { cluster, ruleCounts: _ruleCounts, inferredImpact } = input;

  // 1. Base severity score
  const base = SEVERITY_SCORE[cluster.maxSeverity] ?? 1;

  // 2. Finding count with diminishing returns (logarithmic)
  const findingCount = cluster.findingIds.length;
  const findingBonus = Math.log(1 + findingCount) * 3;

  // 3. Rule variety bonus (more diverse problems → higher priority)
  const ruleVariety = cluster.ruleIds.length * 2;

  // 4. Critical rule bonus
  let criticalBonus = 0;
  for (const ruleId of cluster.ruleIds) {
    if (CRITICAL_RULES.has(ruleId)) {
      criticalBonus += 10;
    }
  }

  // 5. Impact bonus from inference
  const impactBonus =
    inferredImpact === 'high' ? 6 : inferredImpact === 'medium' ? 3 : 0;

  return base + findingBonus + ruleVariety + criticalBonus + impactBonus;
}

// ---------------------------------------------------------------------------
// Impact / effort estimation
// ---------------------------------------------------------------------------

/**
 * Estimate the impact of addressing a cluster.
 */
export function estimateImpact(
  cluster: FindingCluster,
  inferredImpact?: ImpactLevel,
): ImpactLevel {
  // If inference provided a strong signal, use it
  if (inferredImpact) return inferredImpact;

  const count = cluster.findingIds.length;
  const hasCritical = cluster.ruleIds.some((r) => CRITICAL_RULES.has(r));

  if (hasCritical || count >= 6 || cluster.maxSeverity === 'error') return 'high';
  if (count >= 3 || cluster.maxSeverity === 'warning') return 'medium';
  return 'low';
}

/**
 * Estimate the effort required to address a cluster.
 */
export function estimateEffort(cluster: FindingCluster): EffortLevel {
  const count = cluster.findingIds.length;
  const ruleCount = cluster.ruleIds.length;

  // Repository-wide issues are inherently high effort
  if (cluster.scope.type === 'repository') return 'high';

  // Symbol-level issues are usually lower effort
  if (cluster.scope.type === 'symbol' && count <= 3) return 'low';

  if (ruleCount >= 3 || count >= 6) return 'high';
  if (count >= 3 || ruleCount >= 2) return 'medium';
  return 'low';
}
