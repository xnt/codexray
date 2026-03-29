/**
 * Refactor planner module exports for Codexray
 */

export { createRefactorPlan } from './planner.js';
export type { PlannerOptions } from './planner.js';

export { defaultStrategies, deduplicateClusters } from './clustering.js';
export { FileClusteringStrategy, SymbolClusteringStrategy, CategoryClusteringStrategy, NeighborhoodClusteringStrategy } from './clustering.js';

export { builtInPatterns, inferRootCause, buildPreciseRuleCounts } from './inference.js';

export { computePriority, estimateImpact, estimateEffort } from './priority.js';

export { generatePlanItem, generatePlanItems } from './generator.js';

export type {
  RefactorPlan,
  PlanItem,
  PlanScope,
  PlanScopeType,
  ImpactLevel,
  EffortLevel,
  FindingCluster,
  FindingEntry,
  ClusteringStrategy,
  InferencePattern,
  InferenceResult,
} from './types.js';
