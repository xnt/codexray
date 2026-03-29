/**
 * Refactor planning engine types for Codexray
 *
 * Defines the data model for refactor plans, plan items,
 * finding clusters, and inference patterns.
 */

import type { RuleCategory } from '../rules/types.js';

// ---------------------------------------------------------------------------
// Plan scope
// ---------------------------------------------------------------------------

/** The granularity at which a plan item operates */
export type PlanScopeType = 'repository' | 'module' | 'file' | 'symbol';

export interface PlanScope {
  type: PlanScopeType;
  /** Human-readable identifier for the scope (file path, symbol name, …) */
  identifier: string;
}

// ---------------------------------------------------------------------------
// Impact / effort / confidence
// ---------------------------------------------------------------------------

export type ImpactLevel = 'low' | 'medium' | 'high';
export type EffortLevel = 'low' | 'medium' | 'high';

// ---------------------------------------------------------------------------
// Plan item
// ---------------------------------------------------------------------------

export interface PlanItem {
  /** Stable, deterministic identifier */
  id: string;

  /** Human-readable title (e.g. "Simplify parser.ts complexity") */
  title: string;

  /** Where the refactoring applies */
  scope: PlanScope;

  /** IDs of the findings that contributed to this plan item */
  contributingFindings: string[];

  /** Synthesised explanation of *why* this refactoring is needed */
  rationale: string;

  /** Ordered sequence of concrete refactoring steps */
  proposedSteps: string[];

  /** Expected benefit of applying this refactoring */
  estimatedImpact: ImpactLevel;

  /** Rough effort required */
  estimatedEffort: EffortLevel;

  /** Confidence that this inference is correct (0–1) */
  confidence: number;

  /** Numeric priority score (higher = more urgent). Used for sorting. */
  priority: number;
}

// ---------------------------------------------------------------------------
// Refactor plan (top-level output)
// ---------------------------------------------------------------------------

export interface RefactorPlan {
  summary: {
    totalPlanItems: number;
    totalFindingsConsidered: number;
    generatedAt: string;
  };
  /** Plan items sorted by descending priority */
  items: PlanItem[];
}

// ---------------------------------------------------------------------------
// Finding cluster (internal, produced by clustering step)
// ---------------------------------------------------------------------------

export interface FindingCluster {
  /** Unique cluster key (deterministic) */
  key: string;

  /** The scope this cluster represents */
  scope: PlanScope;

  /** IDs of findings in this cluster */
  findingIds: string[];

  /** Set of distinct ruleIds present in this cluster */
  ruleIds: string[];

  /** Set of distinct rule categories present */
  categories: RuleCategory[];

  /** Maximum severity among contributing findings */
  maxSeverity: 'error' | 'warning' | 'info' | 'hint';

  /** Metadata bag for enrichment by later stages */
  metadata: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Inference pattern (used by root-cause inference)
// ---------------------------------------------------------------------------

/** A named heuristic that matches a cluster and produces enrichment data */
export interface InferencePattern {
  /** Unique pattern name */
  name: string;

  /** Human-readable label (used in rationale) */
  label: string;

  /**
   * Return true if this pattern applies to the given cluster.
   * Receives the cluster plus a lookup of ruleId → count for convenience.
   */
  matches(cluster: FindingCluster, ruleCounts: Record<string, number>): boolean;

  /** Produce the rationale fragment and proposed steps when matched */
  infer(cluster: FindingCluster, ruleCounts: Record<string, number>): InferenceResult;
}

export interface InferenceResult {
  /** Fragment appended to the plan item rationale */
  rationale: string;
  /** Additional proposed steps injected into the plan item */
  steps: string[];
  /** Confidence boost/override (0–1, combined via max) */
  confidence: number;
  /** Optional impact hint */
  impact?: ImpactLevel;
}

// ---------------------------------------------------------------------------
// Clustering strategy (composable)
// ---------------------------------------------------------------------------

/** A function that receives findings metadata and produces clusters */
export interface ClusteringStrategy {
  readonly name: string;
  cluster(entries: FindingEntry[]): FindingCluster[];
}

/**
 * Lightweight view of a finding used during clustering.
 * We avoid importing the full Finding type into the planner
 * to keep the module boundary clean.
 */
export interface FindingEntry {
  id: string;
  ruleId: string;
  filePath: string;
  symbolName?: string;
  severity: 'error' | 'warning' | 'info' | 'hint';
  confidence: 'high' | 'medium' | 'low';
  category: RuleCategory;
}
