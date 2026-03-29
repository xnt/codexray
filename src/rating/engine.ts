/**
 * Rating engine for Codexray
 * 
 * Computes an explainable 0-100 maintainability score from rule findings.
 * Uses sophisticated scoring with diminishing returns, hotspot penalties,
 * and systemic breadth penalties.
 */

import type { Finding, Severity, Confidence } from '../findings/types.js';
import type { RuleRatingMetadata, RuleCategory } from '../rules/types.js';
import type {
  RatingBreakdown,
  RatingOptions,
  RuleContribution,
  HotspotFile,
  CategorySummary,
  PenaltyRationale,
  FindingImpact,
  MaintainabilityGrade
} from './types.js';
import { ruleRegistry } from '../rules/registry.js';

/** Default rating options */
const DEFAULT_OPTIONS: Required<RatingOptions> = {
  diminishingReturnsThreshold: 3,
  diminishingReturnsFactor: 0.5,
  hotspotThreshold: 5,
  hotspotMultiplier: 1.5,
  breadthCategoryThreshold: 3,
  breadthPenaltyPerCategory: 5,
  minScoreFloor: 15, // Never go below 15 - working code deserves some credit
  maxPenaltyPerFile: 30, // Cap penalty per file to prevent explosion
  penaltyCurve: 'logarithmic' // Use logarithmic penalty curve instead of linear
};

/** Severity weights for base penalty calculation */
const SEVERITY_WEIGHTS: Record<Severity, number> = {
  error: 10,
  warning: 5,
  info: 2,
  hint: 0.5
};

/** Confidence multipliers */
const CONFIDENCE_MULTIPLIERS: Record<Confidence, number> = {
  high: 1.0,
  medium: 0.75,
  low: 0.5
};

/**
 * Calculate the maintainability rating from findings
 */
export function calculateRating(
  findings: Finding[],
  filesAnalyzed: number,
  options: RatingOptions = {}
): RatingBreakdown {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  
  // Get rule metadata lookup
  const ruleMetadata = buildRuleMetadataMap();
  
  // Calculate base penalties with severity, confidence, and magnitude
  const { ruleContributions, totalBasePenalty } = calculateBasePenalties(findings, ruleMetadata);
  
  // Apply diminishing returns per file per rule
  const { adjustedContributions, diminishingAdjustment } = applyDiminishingReturns(
    ruleContributions,
    findings,
    ruleMetadata,
    opts
  );
  
  // Calculate hotspot penalties
  const { hotspotFiles, hotspotPenalty } = calculateHotspotPenalties(
    adjustedContributions,
    findings,
    opts
  );
  
  // Calculate systemic breadth penalties
  const { categorySummaries, systemicBreadthPenalty } = calculateSystemicBreadthPenalties(
    adjustedContributions,
    opts
  );
  
  // Check for critical rule caps
  const { finalScore, criticalRuleCap, criticalViolations } = applyCriticalRuleCaps(
    adjustedContributions,
    totalBasePenalty,
    diminishingAdjustment,
    hotspotPenalty,
    systemicBreadthPenalty,
    filesAnalyzed,
    opts
  );
  
  // Build penalty rationales
  const penaltyRationales = buildPenaltyRationales(
    diminishingAdjustment,
    hotspotFiles,
    hotspotPenalty,
    categorySummaries,
    systemicBreadthPenalty,
    criticalRuleCap
  );
  
  // Sort and limit top contributing rules
  const topContributingRules = adjustedContributions
    .sort((a, b) => b.totalPenalty - a.totalPenalty)
    .slice(0, 10);
  
  // Sort hotspot files
  const sortedHotspotFiles = hotspotFiles
    .sort((a, b) => b.concentrationScore - a.concentrationScore)
    .slice(0, 10);
  
  return {
    baseScore: 100,
    totalBasePenalty,
    diminishingReturnsAdjustment: diminishingAdjustment,
    hotspotPenalty,
    systemicBreadthPenalty,
    criticalRuleCap,
    finalScore,
    grade: scoreToGrade(finalScore),
    topContributingRules,
    hotspotFiles: sortedHotspotFiles,
    categorySummaries,
    penaltyRationales,
    filesAnalyzed,
    filesWithFindings: new Set(findings.map(f => f.filePath)).size,
    totalFindings: findings.length,
    criticalViolations
  };
}

/**
 * Build a map of rule ID to rating metadata
 */
function buildRuleMetadataMap(): Map<string, RuleRatingMetadata> {
  const map = new Map<string, RuleRatingMetadata>();
  
  for (const rule of ruleRegistry.getAll()) {
    map.set(rule.id, rule.ratingMetadata);
  }
  
  return map;
}

/**
 * Calculate base penalties for all findings
 */
function calculateBasePenalties(
  findings: Finding[],
  ruleMetadata: Map<string, RuleRatingMetadata>
): { ruleContributions: RuleContribution[]; totalBasePenalty: number } {
  const contributionsByRule = new Map<string, RuleContribution>();
  let totalBasePenalty = 0;
  
  for (const finding of findings) {
    const metadata = ruleMetadata.get(finding.ruleId);
    if (!metadata) continue;
    
    const impact = calculateFindingImpact(finding, metadata);
    totalBasePenalty += impact.finalPenalty;
    
    let contribution = contributionsByRule.get(finding.ruleId);
    if (!contribution) {
      contribution = {
        ruleId: finding.ruleId,
        ruleName: finding.ruleId, // Will be updated later
        category: metadata.category,
        findingCount: 0,
        totalPenalty: 0,
        isCritical: metadata.isCritical,
        findingImpacts: [],
        diminishingReturnsApplied: false,
        contributionPercentage: 0
      };
      contributionsByRule.set(finding.ruleId, contribution);
    }
    
    contribution.findingCount++;
    contribution.totalPenalty += impact.finalPenalty;
    contribution.findingImpacts.push(impact);
  }
  
  // Update rule names and calculate percentages
  const contributions = Array.from(contributionsByRule.values());
  for (const contribution of contributions) {
    const rule = ruleRegistry.get(contribution.ruleId);
    if (rule) {
      contribution.ruleName = rule.name;
    }
    contribution.contributionPercentage = totalBasePenalty > 0 
      ? (contribution.totalPenalty / totalBasePenalty) * 100 
      : 0;
  }
  
  return { ruleContributions: contributions, totalBasePenalty };
}

/**
 * Calculate impact for a single finding
 */
function calculateFindingImpact(
  finding: Finding,
  metadata: RuleRatingMetadata
): FindingImpact {
  // Base penalty from severity and rule weight
  const severityWeight = SEVERITY_WEIGHTS[finding.severity];
  const basePenalty = severityWeight * metadata.baseWeight;
  
  // Confidence multiplier
  const confidenceMultiplier = CONFIDENCE_MULTIPLIERS[finding.confidence];
  
  // Magnitude multiplier (if available)
  let magnitudeMultiplier = 1.0;
  if (finding.magnitude && metadata.supportsMagnitude) {
    // Logarithmic scaling to prevent extreme penalties
    magnitudeMultiplier = 1 + Math.log10(Math.max(1, finding.magnitude.severityRatio));
  }
  
  const finalPenalty = basePenalty * confidenceMultiplier * magnitudeMultiplier;
  
  return {
    findingId: finding.id,
    basePenalty,
    severityMultiplier: severityWeight / 5, // Normalize
    confidenceMultiplier,
    magnitudeMultiplier,
    finalPenalty
  };
}

/**
 * Apply diminishing returns for repeated violations in the same file
 */
function applyDiminishingReturns(
  contributions: RuleContribution[],
  findings: Finding[],
  ruleMetadata: Map<string, RuleRatingMetadata>,
  options: Required<RatingOptions>
): { adjustedContributions: RuleContribution[]; diminishingAdjustment: number } {
  // Group findings by file and rule
  const findingsByFileAndRule = new Map<string, Map<string, Finding[]>>();
  
  for (const finding of findings) {
    const fileMap = findingsByFileAndRule.get(finding.filePath) ?? new Map<string, Finding[]>();
    const ruleFindings = fileMap.get(finding.ruleId) ?? [];
    ruleFindings.push(finding);
    fileMap.set(finding.ruleId, ruleFindings);
    findingsByFileAndRule.set(finding.filePath, fileMap);
  }
  
  let totalAdjustment = 0;
  const adjustedContributions = contributions.map(c => ({ ...c, findingImpacts: [...c.findingImpacts] }));
  
  // Apply diminishing returns
  for (const [, fileMap] of findingsByFileAndRule) {
    for (const [ruleId, ruleFindings] of fileMap) {
      const metadata = ruleMetadata.get(ruleId);
      if (!metadata) continue;
      
      const threshold = metadata.diminishingReturnsThreshold ?? options.diminishingReturnsThreshold;
      
      if (ruleFindings.length > threshold) {
        const contribution = adjustedContributions.find(c => c.ruleId === ruleId);
        if (!contribution) continue;
        
        // Sort findings by penalty (highest first) to keep most impactful
        const sortedImpacts = contribution.findingImpacts
          .filter(i => ruleFindings.some(f => f.id === i.findingId))
          .sort((a, b) => b.finalPenalty - a.finalPenalty);
        
        let fileAdjustment = 0;
        
        for (let i = threshold; i < sortedImpacts.length; i++) {
          const originalPenalty = sortedImpacts[i].finalPenalty;
          const reducedPenalty = originalPenalty * options.diminishingReturnsFactor;
          const adjustment = originalPenalty - reducedPenalty;
          
          fileAdjustment += adjustment;
          sortedImpacts[i].finalPenalty = reducedPenalty;
        }
        
        contribution.totalPenalty -= fileAdjustment;
        contribution.diminishingReturnsApplied = true;
        totalAdjustment += fileAdjustment;
      }
    }
  }
  
  // Recalculate percentages
  const totalPenalty = adjustedContributions.reduce((sum, c) => sum + c.totalPenalty, 0);
  for (const contribution of adjustedContributions) {
    contribution.contributionPercentage = totalPenalty > 0 
      ? (contribution.totalPenalty / totalPenalty) * 100 
      : 0;
  }
  
  return { adjustedContributions, diminishingAdjustment: totalAdjustment };
}

/**
 * Calculate hotspot concentration penalties
 */
function calculateHotspotPenalties(
  contributions: RuleContribution[],
  findings: Finding[],
  options: Required<RatingOptions>
): { hotspotFiles: HotspotFile[]; hotspotPenalty: number } {
  // Group findings by file
  const findingsByFile = new Map<string, Finding[]>();
  for (const finding of findings) {
    const list = findingsByFile.get(finding.filePath) ?? [];
    list.push(finding);
    findingsByFile.set(finding.filePath, list);
  }
  
  const hotspotFiles: HotspotFile[] = [];
  let totalHotspotPenalty = 0;
  
  for (const [filePath, fileFindings] of findingsByFile) {
    const categories = new Set(fileFindings.map(f => {
      const rule = ruleRegistry.get(f.ruleId);
      return rule?.ratingMetadata.category;
    }).filter(Boolean));
    
    const rules = new Set(fileFindings.map(f => f.ruleId));
    
    // Calculate total penalty for this file
    let filePenalty = fileFindings.reduce((sum, f) => {
      const contribution = contributions.find(c => c.ruleId === f.ruleId);
      const impact = contribution?.findingImpacts.find(i => i.findingId === f.id);
      return sum + (impact?.finalPenalty ?? 0);
    }, 0);
    
    // Cap per-file penalty to prevent explosion
    filePenalty = Math.min(filePenalty, options.maxPenaltyPerFile);
    
    // Concentration score based on findings count and category diversity
    const concentrationScore = fileFindings.length * (1 + categories.size * 0.2);
    
    const isHotspot = fileFindings.length >= options.hotspotThreshold;
    let hotspotPenalty = 0;
    
    if (isHotspot) {
      // Additive penalty based on excess findings, not multiplicative
      // Base 3 points + 1 per finding over threshold, scaled by concentration
      const excessFindings = fileFindings.length - options.hotspotThreshold;
      hotspotPenalty = (3 + excessFindings) * Math.min(concentrationScore / options.hotspotThreshold, 2);
      hotspotPenalty = Math.min(hotspotPenalty, 20); // Cap hotspot penalty at 20 per file
      totalHotspotPenalty += hotspotPenalty;
    }
    
    hotspotFiles.push({
      filePath,
      findingCount: fileFindings.length,
      categoriesViolated: categories.size,
      rulesViolated: rules.size,
      totalPenalty: filePenalty,
      concentrationScore,
      hotspotPenaltyApplied: isHotspot
    });
  }
  
  return { hotspotFiles, hotspotPenalty: totalHotspotPenalty };
}

/**
 * Calculate systemic breadth penalties
 */
function calculateSystemicBreadthPenalties(
  contributions: RuleContribution[],
  options: Required<RatingOptions>
): { categorySummaries: CategorySummary[]; systemicBreadthPenalty: number } {
  // Group by category
  const byCategory = new Map<RuleCategory, { rules: Set<string>; findings: number; penalty: number }>();
  
  for (const contribution of contributions) {
    const existing = byCategory.get(contribution.category) ?? { rules: new Set(), findings: 0, penalty: 0 };
    existing.rules.add(contribution.ruleId);
    existing.findings += contribution.findingCount;
    existing.penalty += contribution.totalPenalty;
    byCategory.set(contribution.category, existing);
  }
  
  const categorySummaries: CategorySummary[] = [];
  let categoriesWithViolations = 0;
  
  for (const [category, data] of byCategory) {
    if (data.rules.size > 0) {
      categoriesWithViolations++;
    }
    
    categorySummaries.push({
      category,
      rulesViolated: data.rules.size,
      findingCount: data.findings,
      totalPenalty: data.penalty,
      contributesToBreadthPenalty: false // Will update below
    });
  }
  
  // Calculate breadth penalty
  let systemicBreadthPenalty = 0;
  if (categoriesWithViolations >= options.breadthCategoryThreshold) {
    const excessCategories = categoriesWithViolations - options.breadthCategoryThreshold + 1;
    systemicBreadthPenalty = excessCategories * options.breadthPenaltyPerCategory;
    
    // Mark contributing categories
    for (const summary of categorySummaries) {
      if (summary.rulesViolated > 0) {
        summary.contributesToBreadthPenalty = true;
      }
    }
  }
  
  return { categorySummaries, systemicBreadthPenalty };
}

/**
 * Apply critical rule caps and escalation
 */
function applyCriticalRuleCaps(
  contributions: RuleContribution[],
  totalBasePenalty: number,
  diminishingAdjustment: number,
  hotspotPenalty: number,
  systemicBreadthPenalty: number,
  filesAnalyzed: number,
  options: Required<RatingOptions>
): { finalScore: number; criticalRuleCap?: number; criticalViolations: number } {
  // Apply logarithmic scaling to base penalty if enabled
  let adjustedBasePenalty = totalBasePenalty;
  if (options.penaltyCurve === 'logarithmic' && totalBasePenalty > 50) {
    // Logarithmic curve: penalties grow slower as they get larger
    // 50 -> 50, 100 -> 70, 200 -> 90, 500 -> 110, 1000 -> 130
    adjustedBasePenalty = 50 + 30 * Math.log10(totalBasePenalty / 50);
  }
  
  // Scale penalties by codebase size (more files = more tolerance)
  // Apply a scaling factor that reduces penalty impact for larger codebases
  const sizeScalingFactor = Math.min(1, 10 / Math.sqrt(filesAnalyzed));
  adjustedBasePenalty *= sizeScalingFactor;
  
  // Calculate pre-cap score
  let score = 100 - adjustedBasePenalty + diminishingAdjustment - hotspotPenalty - systemicBreadthPenalty;
  
  // Count critical violations and find lowest cap
  let lowestCap: number | undefined;
  let criticalViolations = 0;
  
  for (const contribution of contributions) {
    if (contribution.isCritical && contribution.findingCount > 0) {
      criticalViolations += contribution.findingCount;
      
      const rule = ruleRegistry.get(contribution.ruleId);
      if (rule?.ratingMetadata.scoreCap !== undefined) {
        if (lowestCap === undefined || rule.ratingMetadata.scoreCap < lowestCap) {
          lowestCap = rule.ratingMetadata.scoreCap;
        }
      }
    }
  }
  
  // Apply cap if needed (but don't let it go below the floor)
  const effectiveCap = lowestCap !== undefined 
    ? Math.max(lowestCap, options.minScoreFloor)
    : undefined;
  
  if (effectiveCap !== undefined && score > effectiveCap) {
    score = effectiveCap;
  }
  
  // Apply minimum score floor - working code deserves credit!
  score = Math.max(options.minScoreFloor, score);
  
  // Clamp to 0-100
  score = Math.min(100, score);
  
  return { 
    finalScore: score, 
    criticalRuleCap: lowestCap, 
    criticalViolations
  };
}

/**
 * Build penalty rationales for transparency
 */
function buildPenaltyRationales(
  diminishingAdjustment: number,
  hotspotFiles: HotspotFile[],
  hotspotPenalty: number,
  categorySummaries: CategorySummary[],
  systemicBreadthPenalty: number,
  criticalRuleCap: number | undefined
): PenaltyRationale[] {
  const rationales: PenaltyRationale[] = [];
  
  if (diminishingAdjustment > 0) {
    rationales.push({
      type: 'diminishing-returns',
      description: `Diminishing returns reduced penalties by ${diminishingAdjustment.toFixed(1)} points for files with many similar violations`,
      penaltyAmount: -diminishingAdjustment, // Negative because it reduces penalty
      affectedItems: ['Repeated violations in same file']
    });
  }
  
  const hotspotFilesList = hotspotFiles.filter(f => f.hotspotPenaltyApplied);
  if (hotspotFilesList.length > 0) {
    rationales.push({
      type: 'hotspot-concentration',
      description: `Hotspot concentration penalty of ${hotspotPenalty.toFixed(1)} points applied to ${hotspotFilesList.length} files with disproportionate impact`,
      penaltyAmount: hotspotPenalty,
      affectedItems: hotspotFilesList.map(f => f.filePath).slice(0, 5)
    });
  }
  
  const breadthCategories = categorySummaries.filter(c => c.contributesToBreadthPenalty);
  if (systemicBreadthPenalty > 0 && breadthCategories.length > 0) {
    rationales.push({
      type: 'systemic-breadth',
      description: `Systemic breadth penalty of ${systemicBreadthPenalty.toFixed(1)} points for violations across ${breadthCategories.length} categories`,
      penaltyAmount: systemicBreadthPenalty,
      affectedItems: breadthCategories.map(c => c.category)
    });
  }
  
  if (criticalRuleCap !== undefined) {
    rationales.push({
      type: 'critical-rule-cap',
      description: `Score capped at ${criticalRuleCap} due to critical architectural rule violations`,
      penaltyAmount: 0, // The cap itself isn't a penalty amount
      affectedItems: ['Critical architectural rules']
    });
  }
  
  return rationales;
}

/**
 * Convert score to letter grade
 */
function scoreToGrade(score: number): MaintainabilityGrade {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

/**
 * Get grade color for terminal output
 */
export function getGradeColor(grade: MaintainabilityGrade): string {
  switch (grade) {
    case 'A': return '\x1b[32m'; // Green
    case 'B': return '\x1b[36m'; // Cyan
    case 'C': return '\x1b[33m'; // Yellow
    case 'D': return '\x1b[35m'; // Magenta
    case 'F': return '\x1b[31m'; // Red
  }
}

/**
 * Get grade description
 */
export function getGradeDescription(grade: MaintainabilityGrade): string {
  switch (grade) {
    case 'A': return 'Excellent maintainability';
    case 'B': return 'Good maintainability with minor issues';
    case 'C': return 'Acceptable maintainability with notable issues';
    case 'D': return 'Poor maintainability, refactoring recommended';
    case 'F': return 'Critical maintainability issues, immediate attention required';
  }
}
