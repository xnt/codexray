/**
 * Configuration types for Codexray
 * 
 * Schema-based configuration that can be extended later.
 */

import type { Severity } from '../findings/types.js';
import type { RuleConfig } from '../rules/types.js';

export interface CodexrayConfig {
  /** Config file version */
  version: string;
  
  /** Root directory for analysis */
  root?: string;
  
  /** Files to include (glob patterns) */
  include?: string[];
  
  /** Files to exclude (glob patterns) */
  exclude?: string[];
  
  /** Rule configurations */
  rules?: Record<string, RuleConfig>;
  
  /** Global severity override */
  severity?: Severity;
  
  /** Output configuration */
  output?: OutputConfig;
  
  /** Fix configuration */
  fix?: FixConfig;
}

export interface OutputConfig {
  /** Default output format */
  format: 'terminal' | 'json' | 'markdown';
  
  /** Output file path (optional, defaults to stdout) */
  file?: string;
  
  /** Whether to include code snippets in output */
  includeCodeSnippets: boolean;
  
  /** Maximum number of findings to show */
  maxFindings?: number;
}

export interface FixConfig {
  /** Enable autofix by default */
  enabled: boolean;
  
  /** Only apply safe fixes */
  safeOnly: boolean;
  
  /** Create backups before fixing */
  createBackup: boolean;
  
  /** Rules that are allowed to autofix */
  allowedRules?: string[];
}

export interface ScanOptions {
  /** Path to scan */
  path: string;
  
  /** Config file path */
  configPath?: string;
  
  /** Rule IDs to run (optional, runs all if not specified) */
  rules?: string[];
  
  /** Output format */
  format?: 'terminal' | 'json' | 'markdown';
  
  /** Output file path */
  outputFile?: string;
  
  /** Whether to include autofix metadata */
  includeFixInfo?: boolean;
}

export interface ReportOptions {
  /** Path to analyze */
  path: string;
  
  /** Output format */
  format: 'terminal' | 'json' | 'markdown';
  
  /** Output file path */
  outputFile?: string;
  
  /** Report title */
  title?: string;
}

export interface FixCommandOptions {
  /** Path to fix */
  path: string;
  
  /** Dry run mode */
  dryRun: boolean;
  
  /** Only fix specific rules */
  rules?: string[];
  
  /** Create backups */
  createBackup: boolean;
}

/**
 * Default configuration values
 */
export const DEFAULT_CONFIG: CodexrayConfig = {
  version: '1.0.0',
  include: ['**/*.ts', '**/*.tsx'],
  exclude: ['node_modules/**', 'dist/**', '**/*.d.ts'],
  rules: {},
  output: {
    format: 'terminal',
    includeCodeSnippets: true
  },
  fix: {
    enabled: true,
    safeOnly: true,
    createBackup: false
  }
};
