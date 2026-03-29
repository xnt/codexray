/**
 * Rating engine exports for Codexray
 */

export { calculateRating, getGradeColor, getGradeDescription } from './engine.js';
export type {
  MaintainabilityGrade,
  RatingBreakdown,
  RatingOptions,
  RuleContribution,
  HotspotFile,
  CategorySummary,
  PenaltyRationale,
  FindingImpact
} from './types.js';
