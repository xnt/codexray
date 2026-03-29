/**
 * Core finding types for Codexray
 * 
 * A finding represents a detected issue in the codebase.
 */

export type Severity = 'error' | 'warning' | 'info' | 'hint';

/**
 * Confidence level of a finding - how certain the rule is about this issue
 */
export type Confidence = 'high' | 'medium' | 'low';

/**
 * Magnitude of a finding - the relative impact/scale of the issue
 * This is rule-specific: for large functions it's lines over limit,
 * for nesting it's depth exceeded, etc.
 */
export interface FindingMagnitude {
  /** The measured value (e.g., 150 lines, nesting depth of 6) */
  value: number;
  
  /** The threshold that was exceeded */
  threshold: number;
  
  /** The unit of measurement */
  unit: string;
  
  /** Normalized severity ratio (value / threshold, capped at reasonable max) */
  severityRatio: number;
}

export interface SourceRange {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

export interface SuggestedAction {
  description: string;
  priority: 'high' | 'medium' | 'low';
}

export interface FixMetadata {
  isAutoFixable: boolean;
  fixId?: string;
  description?: string;
}

export interface Finding {
  /** Unique identifier for this finding */
  id: string;
  
  /** The rule that generated this finding */
  ruleId: string;
  
  /** Severity level */
  severity: Severity;
  
  /** Confidence level - how certain the rule is about this issue */
  confidence: Confidence;
  
  /** Magnitude of the issue - rule-specific impact measurement */
  magnitude?: FindingMagnitude;
  
  /** Short title for the finding */
  title: string;
  
  /** Detailed message explaining the issue */
  message: string;
  
  /** Absolute or relative file path */
  filePath: string;
  
  /** Optional symbol name (function, class, method name) */
  symbolName?: string;
  
  /** Source location */
  range: SourceRange;
  
  /** Suggested actions for fixing */
  suggestedActions?: SuggestedAction[];
  
  /** Fix metadata if autofix is available */
  fix?: FixMetadata;
  
  /** Additional context-specific metadata */
  metadata?: Record<string, unknown>;
}

export interface FindingsResult {
  /** All findings from the analysis */
  findings: Finding[];
  
  /** Summary statistics */
  summary: {
    total: number;
    bySeverity: Record<Severity, number>;
    byRule: Record<string, number>;
    filesAnalyzed: number;
    filesWithIssues: number;
  };
  
  /** List of scanned files */
  scannedFiles: string[];
  
  /** Timestamp of analysis */
  timestamp: string;
  
  /** Path that was analyzed */
  analyzedPath: string;
  
  /** Maintainability rating breakdown */
  rating?: import('../rating/types.js').RatingBreakdown;
}
