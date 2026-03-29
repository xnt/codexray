/**
 * Tests for JSON reporter
 */

import { describe, it, expect } from 'vitest';
import { formatJson, parseJsonOutput } from '../../src/reporters/json.js';
import type { FindingsResult } from '../../src/findings/types.js';

describe('json reporter', () => {
  function createMockResult(overrides: Partial<FindingsResult> = {}): FindingsResult {
    return {
      findings: [],
      summary: {
        total: 0,
        bySeverity: { error: 0, warning: 0, info: 0, hint: 0 },
        byRule: {},
        filesAnalyzed: 3,
        filesWithIssues: 0
      },
      scannedFiles: ['src/file1.ts', 'src/file2.ts', 'src/file3.ts'],
      timestamp: '2024-01-01T00:00:00.000Z',
      analyzedPath: '/test/project',
      ...overrides
    };
  }

  describe('formatJson', () => {
    it('should include scanned files in JSON output', () => {
      const result = createMockResult();
      const json = formatJson(result);
      const parsed = JSON.parse(json);
      
      expect(parsed.scannedFiles).toBeDefined();
      expect(parsed.scannedFiles).toHaveLength(3);
      expect(parsed.scannedFiles).toContain('src/file1.ts');
      expect(parsed.scannedFiles).toContain('src/file2.ts');
      expect(parsed.scannedFiles).toContain('src/file3.ts');
    });

    it('should include all required fields', () => {
      const result = createMockResult();
      const json = formatJson(result);
      const parsed = JSON.parse(json);
      
      expect(parsed.version).toBe('1.0.0');
      expect(parsed.timestamp).toBe('2024-01-01T00:00:00.000Z');
      expect(parsed.analyzedPath).toBe('/test/project');
      expect(parsed.summary).toBeDefined();
      expect(parsed.findings).toBeDefined();
    });

    it('should handle empty scanned files', () => {
      const result = createMockResult({
        scannedFiles: [],
        summary: {
          total: 0,
          bySeverity: { error: 0, warning: 0, info: 0, hint: 0 },
          byRule: {},
          filesAnalyzed: 0,
          filesWithIssues: 0
        }
      });
      
      const json = formatJson(result);
      const parsed = JSON.parse(json);
      
      expect(parsed.scannedFiles).toEqual([]);
    });

    it('should output valid JSON', () => {
      const result = createMockResult();
      const json = formatJson(result);
      
      expect(() => JSON.parse(json)).not.toThrow();
    });

    it('should support compact output', () => {
      const result = createMockResult();
      const json = formatJson(result, { pretty: false });
      
      // Compact JSON should not have newlines
      expect(json).not.toContain('\n');
    });
  });

  describe('parseJsonOutput', () => {
    it('should parse JSON output back to object', () => {
      const result = createMockResult();
      const json = formatJson(result);
      const parsed = parseJsonOutput(json);
      
      expect(parsed.scannedFiles).toHaveLength(3);
      expect(parsed.summary.filesAnalyzed).toBe(3);
    });
  });
});
