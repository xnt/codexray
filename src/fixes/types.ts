/**
 * Fix/edit types for Codexray
 * 
 * Represents code modifications that can be applied to fix findings.
 */

import type { TextEdit } from '../rules/types.js';

export interface FixPlan {
  /** The finding this fix addresses */
  findingId: string;
  
  /** Human-readable description */
  description: string;
  
  /** Whether this fix is safe to apply automatically */
  isSafe: boolean;
  
  /** Risk level if applied */
  risk: 'low' | 'medium' | 'high';
  
  /** The edits to apply */
  edits: TextEdit[];
  
  /** File path */
  filePath: string;
}

export interface FixResult {
  /** Whether the fix was applied successfully */
  success: boolean;
  
  /** Finding ID that was fixed */
  findingId: string;
  
  /** Error message if fix failed */
  error?: string;
  
  /** Backup of original content (for potential rollback) */
  originalContent?: string;
}

export interface FixReport {
  /** All fix results */
  results: FixResult[];
  
  /** Summary */
  summary: {
    total: number;
    successful: number;
    failed: number;
    skipped: number;
  };
  
  /** Timestamp */
  timestamp: string;
}

export type FixMode = 'dry-run' | 'apply';

export interface FixOptions {
  /** Fix mode */
  mode: FixMode;
  
  /** Only fix findings matching these rule IDs */
  rules?: string[];
  
  /** Only fix findings matching these severities */
  severities?: string[];
  
  /** Create backup files before applying fixes */
  createBackup?: boolean;
}
