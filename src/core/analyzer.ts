/**
 * Analyzer for Codexray
 * 
 * Runs rules against source files and produces findings.
 */

import type { Finding, FindingsResult, Severity } from '../findings/types.js';
import type { Rule, RuleConfig } from '../rules/types.js';
import type { CodexrayConfig } from '../config/types.js';
import { ruleRegistry, generateFindingId } from '../rules/registry.js';
import { builtInRules } from '../rules/implementations/index.js';
import type { ScanResult, ScannedFile } from './scanner.js';
import { calculateRating } from '../rating/engine.js';
import type { RatingOptions } from '../rating/types.js';

// Register built-in rules on module load
builtInRules.forEach(rule => ruleRegistry.register(rule));

export interface AnalyzeOptions {
  /** Rules to run (defaults to all enabled) */
  rules?: string[];
  
  /** Custom configuration */
  config?: CodexrayConfig;
  
  /** Include rating calculation in results */
  includeRating?: boolean;
  
  /** Rating engine options */
  ratingOptions?: RatingOptions;
}

/**
 * Analyze a scanned project
 */
export function analyze(scanResult: ScanResult, options: AnalyzeOptions = {}): FindingsResult {
  const { rules: requestedRules, config, includeRating = true, ratingOptions } = options;
  const findings: Finding[] = [];
  const filesWithIssues = new Set<string>();
  
  // Get rules to run
  const rulesToRun = requestedRules
    ? requestedRules.map(id => ruleRegistry.get(id)).filter((r): r is Rule => r !== undefined)
    : ruleRegistry.getEnabledRules(config?.rules);
  
  // Run each rule against each file
  for (const scannedFile of scanResult.files) {
    const fileFindings = analyzeFile(scannedFile, rulesToRun, config);
    
    if (fileFindings.length > 0) {
      filesWithIssues.add(scannedFile.relativePath);
      findings.push(...fileFindings);
    }
  }
  
  // Build summary
  const summary = buildSummary(findings, scanResult.files.length, filesWithIssues.size);
  
  // Get list of scanned files (relative paths)
  const scannedFiles = scanResult.files.map(f => f.relativePath);
  
  // Calculate rating if requested
  const rating = includeRating 
    ? calculateRating(findings, scanResult.files.length, ratingOptions)
    : undefined;
  
  return {
    findings,
    summary,
    scannedFiles,
    timestamp: new Date().toISOString(),
    analyzedPath: scanResult.rootPath,
    rating
  };
}

/**
 * Analyze a single file
 */
function analyzeFile(
  scannedFile: ScannedFile,
  rules: Rule[],
  config?: CodexrayConfig
): Finding[] {
  const findings: Finding[] = [];
  
  for (const rule of rules) {
    const ruleConfig = getRuleConfig(rule.id, config);
    
    // Skip disabled rules
    if (ruleConfig.enabled === false) {
      continue;
    }
    
    const context = {
      sourceFile: scannedFile.sourceFile,
      filePath: scannedFile.relativePath,
      config: ruleConfig,
      generateId: generateFindingId
    };
    
    const result = rule.check(context);
    findings.push(...result.findings);
  }
  
  return findings;
}

/**
 * Get configuration for a specific rule
 */
function getRuleConfig(ruleId: string, config?: CodexrayConfig): RuleConfig {
  const ruleConfigs = config?.rules ?? {};
  const ruleConfig = ruleConfigs[ruleId] as Partial<RuleConfig> | undefined;
  const rule = ruleRegistry.get(ruleId);
  
  return {
    enabled: ruleConfig?.enabled ?? true,
    options: { ...(rule?.defaultConfig.options ?? {}), ...(ruleConfig?.options ?? {}) },
    severity: ruleConfig?.severity ?? rule?.defaultSeverity
  };
}

/**
 * Build summary statistics
 */
function buildSummary(
  findings: Finding[],
  filesAnalyzed: number,
  filesWithIssues: number
): FindingsResult['summary'] {
  const bySeverity: Record<Severity, number> = {
    error: 0,
    warning: 0,
    info: 0,
    hint: 0
  };
  
  const byRule: Record<string, number> = {};
  
  for (const finding of findings) {
    bySeverity[finding.severity]++;
    byRule[finding.ruleId] = (byRule[finding.ruleId] ?? 0) + 1;
  }
  
  return {
    total: findings.length,
    bySeverity,
    byRule,
    filesAnalyzed,
    filesWithIssues
  };
}

/**
 * Get all available rules
 */
export function getAvailableRules() {
  return ruleRegistry.getAllMetadata();
}

/**
 * Get findings for a specific file
 */
export function getFindingsForFile(findings: Finding[], filePath: string): Finding[] {
  return findings.filter(f => f.filePath === filePath);
}

/**
 * Get findings by severity
 */
export function getFindingsBySeverity(findings: Finding[], severity: Severity): Finding[] {
  return findings.filter(f => f.severity === severity);
}

/**
 * Get findings by rule
 */
export function getFindingsByRule(findings: Finding[], ruleId: string): Finding[] {
  return findings.filter(f => f.ruleId === ruleId);
}

/**
 * Get auto-fixable findings
 */
export function getAutoFixableFindings(findings: Finding[]): Finding[] {
  return findings.filter(f => f.fix?.isAutoFixable === true);
}
