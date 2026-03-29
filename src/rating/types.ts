/**
 * Rating engine types for Codexray
 * 
 * Defines the structure for the maintainability rating and breakdown.
 */

import type { RuleCategory } from '../rules/types.js';

/**
 * Maintainability grade based on score
 */
export type MaintainabilityGrade = 'A' | 'B' | 'C' | 'D' | 'F';

/**
 * Score impact for a single finding contribution
 */
export interface FindingImpact {
  /** The finding ID */
  findingId: string;
  
  /** Base penalty before adjustments */
  basePenalty: number;
  
  /** Severity multiplier applied */
  severityMultiplier: number;
  
  /** Confidence multiplier applied */
  confidenceMultiplier: number;
  
  /** Magnitude multiplier applied (if applicable) */
  magnitudeMultiplier: number;
  
  /** Final calculated penalty */
  finalPenalty: number;
}

/**
 * Contribution of a rule to the overall score
 */
export interface RuleContribution {
  /** Rule ID */
  ruleId: string;
  
  /** Rule name */
  ruleName: string;
  
  /** Rule category */
  category: RuleCategory;
  
  /** Number of findings from this rule */
  findingCount: number;
  
  /** Total penalty from this rule */
  totalPenalty: number;
  
  /** Whether this is a critical rule */
  isCritical: boolean;
  
  /** Individual finding impacts */
  findingImpacts: FindingImpact[];
  
  /** Diminishing returns applied */
  diminishingReturnsApplied: boolean;
  
  /** Percentage contribution to total penalty */
  contributionPercentage: number;
}

/**
 * Hotspot file information
 */
export interface HotspotFile {
  /** File path */
  filePath: string;
  
  /** Number of findings in this file */
  findingCount: number;
  
  /** Number of different rule categories violated */
  categoriesViolated: number;
  
  /** Number of different rules violated */
  rulesViolated: number;
  
  /** Total penalty from this file */
  totalPenalty: number;
  
  /** Hotspot concentration score (higher = more concentrated) */
  concentrationScore: number;
  
  /** Whether hotspot penalty was applied */
  hotspotPenaltyApplied: boolean;
}

/**
 * Category summary for systemic breadth analysis
 */
export interface CategorySummary {
  /** Category name */
  category: RuleCategory;
  
  /** Number of rules violated in this category */
  rulesViolated: number;
  
  /** Number of findings in this category */
  findingCount: number;
  
  /** Total penalty from this category */
  totalPenalty: number;
  
  /** Whether this category contributes to systemic breadth penalty */
  contributesToBreadthPenalty: boolean;
}

/**
 * Penalty rationale for transparency
 */
export interface PenaltyRationale {
  /** Type of penalty */
  type: 'diminishing-returns' | 'hotspot-concentration' | 'systemic-breadth' | 'critical-rule-cap' | 'base-penalty';
  
  /** Human-readable description */
  description: string;
  
  /** Penalty amount */
  penaltyAmount: number;
  
  /** Affected rules/files/categories */
  affectedItems: string[];
}

/**
 * Complete rating breakdown for rendering
 */
export interface RatingBreakdown {
  /** Base score before penalties (starts at 100) */
  baseScore: number;
  
  /** Sum of all base penalties from findings */
  totalBasePenalty: number;
  
  /** Diminishing returns adjustment */
  diminishingReturnsAdjustment: number;
  
  /** Hotspot concentration penalty */
  hotspotPenalty: number;
  
  /** Systemic breadth penalty */
  systemicBreadthPenalty: number;
  
  /** Critical rule cap applied (if any) */
  criticalRuleCap?: number;
  
  /** Final calculated score (0-100) */
  finalScore: number;
  
  /** Maintainability grade */
  grade: MaintainabilityGrade;
  
  /** Top contributing rules (sorted by penalty) */
  topContributingRules: RuleContribution[];
  
  /** Hotspot files (sorted by concentration) */
  hotspotFiles: HotspotFile[];
  
  /** Category summaries */
  categorySummaries: CategorySummary[];
  
  /** Penalty rationales for major penalties */
  penaltyRationales: PenaltyRationale[];
  
  /** Number of files analyzed */
  filesAnalyzed: number;
  
  /** Number of files with findings */
  filesWithFindings: number;
  
  /** Total number of findings */
  totalFindings: number;
  
  /** Number of critical rule violations */
  criticalViolations: number;
}

/**
 * Rating engine options
 */
export interface RatingOptions {
  /** Threshold for diminishing returns (violations per file per rule) */
  diminishingReturnsThreshold?: number;
  
  /** Factor for diminishing returns penalty reduction (0-1) */
  diminishingReturnsFactor?: number;
  
  /** Threshold for hotspot detection (findings per file) */
  hotspotThreshold?: number;
  
  /** Multiplier for hotspot penalty */
  hotspotMultiplier?: number;
  
  /** Minimum number of categories for systemic breadth penalty */
  breadthCategoryThreshold?: number;
  
  /** Penalty per category exceeding threshold */
  breadthPenaltyPerCategory?: number;
  
  /** Minimum score floor - prevents scores from going too low (0-100) */
  minScoreFloor?: number;
  
  /** Maximum penalty per file to prevent explosion */
  maxPenaltyPerFile?: number;
  
  /** Penalty curve: 'linear' or 'logarithmic' */
  penaltyCurve?: 'linear' | 'logarithmic';
}
