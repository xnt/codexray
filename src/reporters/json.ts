/**
 * JSON reporter for Codexray
 * 
 * Outputs findings as structured JSON.
 */

import type { Finding, FindingsResult } from '../findings/types.js';

export interface JsonReporterOptions {
  /** Pretty print with indentation */
  pretty?: boolean;
  
  /** Include metadata */
  includeMetadata?: boolean;
}

export interface JsonOutput {
  /** Report version */
  version: string;

  /** Attribution */
  attribution: string;
  
  /** Analysis timestamp */
  timestamp: string;
  
  /** Path that was analyzed */
  analyzedPath: string;
  
  /** Summary statistics */
  summary: FindingsResult['summary'];
  
  /** List of scanned files */
  scannedFiles: string[];
  
  /** All findings */
  findings: JsonFinding[];
}

export interface JsonFinding {
  /** Unique ID */
  id: string;
  
  /** Rule ID */
  ruleId: string;
  
  /** Severity */
  severity: string;
  
  /** Title */
  title: string;
  
  /** Message */
  message: string;
  
  /** File path */
  filePath: string;
  
  /** Symbol name */
  symbolName?: string;
  
  /** Location */
  location: {
    start: { line: number; column: number };
    end: { line: number; column: number };
  };
  
  /** Is auto-fixable */
  isAutoFixable: boolean;
  
  /** Suggested actions */
  suggestions?: Array<{ description: string; priority: string }>;
  
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Format findings as JSON
 */
export function formatJson(
  result: FindingsResult,
  options: JsonReporterOptions = {}
): string {
  const { pretty = true, includeMetadata = true } = options;
  
  const output: JsonOutput = {
    version: '1.0.0',
    attribution: 'made with Grok & Codexray [https://github.com/xnt/codexray] by Vicente Plata [https://x.com/xnt]',
    timestamp: result.timestamp,
    analyzedPath: result.analyzedPath,
    summary: result.summary,
    scannedFiles: result.scannedFiles,
    findings: result.findings.map(f => convertFinding(f, includeMetadata))
  };
  
  return JSON.stringify(output, null, pretty ? 2 : 0);
}

/**
 * Convert a Finding to JSON format
 */
function convertFinding(finding: Finding, includeMetadata: boolean): JsonFinding {
  return {
    id: finding.id,
    ruleId: finding.ruleId,
    severity: finding.severity,
    title: finding.title,
    message: finding.message,
    filePath: finding.filePath,
    symbolName: finding.symbolName,
    location: {
      start: { line: finding.range.startLine, column: finding.range.startColumn },
      end: { line: finding.range.endLine, column: finding.range.endColumn }
    },
    isAutoFixable: finding.fix?.isAutoFixable ?? false,
    suggestions: finding.suggestedActions?.map(a => ({
      description: a.description,
      priority: a.priority
    })),
    metadata: includeMetadata ? finding.metadata : undefined
  };
}

/**
 * Write JSON output to a file
 */
export function writeJsonToFile(
  result: FindingsResult,
  filePath: string,
  options: JsonReporterOptions = {}
): void {
  const fs = require('fs');
  const content = formatJson(result, options);
  fs.writeFileSync(filePath, content, 'utf-8');
}

/**
 * Parse JSON output back to FindingsResult
 */
export function parseJsonOutput(json: string): JsonOutput {
  return JSON.parse(json) as JsonOutput;
}
