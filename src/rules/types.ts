/**
 * Rule system types for Codexray
 * 
 * Rules analyze code and produce findings.
 */

import type { SourceFile, Node } from 'ts-morph';
import type { Finding, Severity, Confidence } from '../findings/types.js';

/**
 * Rule category for systemic breadth penalties
 */
export type RuleCategory = 'maintainability' | 'complexity' | 'style' | 'correctness' | 'architecture';

/**
 * Rating metadata for a rule - controls how findings affect the maintainability score
 */
export interface RuleRatingMetadata {
  /** Category for systemic breadth calculations */
  category: RuleCategory;
  
  /** 
   * Base weight for this rule's impact on the score (0-10)
   * Higher = more impact on maintainability
   */
  baseWeight: number;
  
  /** 
   * Whether this is a critical architectural rule.
   * Critical rules have escalation effects and can cap the max score.
   */
  isCritical: boolean;
  
  /** 
   * Maximum score cap when critical violations exist (0-100).
   * If undefined, no cap is applied.
   */
  scoreCap?: number;
  
  /** 
   * Default confidence level for findings from this rule.
   * Can be overridden per-finding.
   */
  defaultConfidence: Confidence;
  
  /** 
   * Whether findings from this rule support magnitude measurement.
   * If true, findings should include magnitude data.
   */
  supportsMagnitude: boolean;
  
  /** 
   * Threshold for diminishing returns (violations per file before penalty reduction).
   * Default is 3.
   */
  diminishingReturnsThreshold?: number;
}

export interface RuleConfig {
  /** Whether the rule is enabled */
  enabled: boolean;
  
  /** Rule-specific options */
  options?: Record<string, unknown>;
  
  /** Override severity level */
  severity?: Severity;
}

export interface RuleContext {
  /** The source file being analyzed */
  sourceFile: SourceFile;
  
  /** Absolute file path */
  filePath: string;
  
  /** Rule configuration */
  config: RuleConfig;
  
  /** Helper to generate unique finding IDs */
  generateId: () => string;
}

export interface RuleResult {
  findings: Finding[];
}

/**
 * Base interface for all rules
 */
export interface Rule {
  /** Unique rule identifier (e.g., 'no-large-functions') */
  id: string;
  
  /** Human-readable rule name */
  name: string;
  
  /** Description of what the rule checks */
  description: string;
  
  /** Default severity level */
  defaultSeverity: Severity;
  
  /** Default configuration */
  defaultConfig: RuleConfig;
  
  /** Rating metadata for scoring calculations */
  ratingMetadata: RuleRatingMetadata;
  
  /**
   * Check a source file and return findings
   */
  check(context: RuleContext): RuleResult;
  
  /**
   * Optional: Get nodes that this rule is interested in
   * Used for optimization - only called if rule is enabled
   */
  getTargetNodes?(sourceFile: SourceFile): Node[];
}

/**
 * Interface for rules that support autofix
 */
export interface AutoFixableRule extends Rule {
  /**
   * Check if a finding can be safely auto-fixed
   */
  canAutoFix(finding: Finding): boolean;
  
  /**
   * Generate fix edits for a finding
   * Returns null if fix cannot be applied safely
   */
  generateFix(finding: Finding, sourceFile: SourceFile): FixEdits | null;
}

export interface FixEdits {
  /** Text replacements to apply */
  edits: TextEdit[];
  
  /** Description of what the fix does */
  description: string;
}

export interface TextEdit {
  /** Start position in the file */
  start: number;
  
  /** End position in the file */
  end: number;
  
  /** New text to insert */
  newText: string;
}

/**
 * Rule metadata for documentation and listing
 */
export interface RuleMetadata {
  id: string;
  name: string;
  description: string;
  defaultSeverity: Severity;
  hasAutoFix: boolean;
  category: RuleCategory;
  isCritical: boolean;
  baseWeight: number;
}
