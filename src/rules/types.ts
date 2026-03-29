/**
 * Rule system types for Codexray
 * 
 * Rules analyze code and produce findings.
 */

import type { SourceFile, Node } from 'ts-morph';
import type { Finding, Severity } from '../findings/types.js';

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
  category: 'maintainability' | 'complexity' | 'style' | 'correctness';
}
