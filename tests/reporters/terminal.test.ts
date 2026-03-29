/**
 * Tests for terminal reporter
 */

import { describe, it, expect } from 'vitest';
import { formatTerminal } from '../../src/reporters/terminal.js';
import type { FindingsResult } from '../../src/findings/types.js';

// Strip ANSI color codes for testing
function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[0-9;]*m/g, '');
}

describe('terminal reporter', () => {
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

  describe('formatTerminal', () => {
    it('should include scanned files in output', () => {
      const result = createMockResult();
      const output = stripAnsi(formatTerminal(result));
      
      expect(output).toContain('Scanned Files:');
      expect(output).toContain('src/file1.ts');
      expect(output).toContain('src/file2.ts');
      expect(output).toContain('src/file3.ts');
    });

    it('should show correct file count in summary', () => {
      const result = createMockResult({
        summary: {
          total: 0,
          bySeverity: { error: 0, warning: 0, info: 0, hint: 0 },
          byRule: {},
          filesAnalyzed: 5,
          filesWithIssues: 0
        },
        scannedFiles: ['a.ts', 'b.ts', 'c.ts', 'd.ts', 'e.ts']
      });
      
      const output = stripAnsi(formatTerminal(result));
      expect(output).toContain('Files analyzed: 5');
    });

    it('should show files with issues count', () => {
      const result = createMockResult({
        summary: {
          total: 3,
          bySeverity: { error: 0, warning: 3, info: 0, hint: 0 },
          byRule: { 'no-large-functions': 3 },
          filesAnalyzed: 3,
          filesWithIssues: 2
        }
      });
      
      const output = stripAnsi(formatTerminal(result));
      expect(output).toContain('Files with issues: 2');
    });

    it('should handle empty scanned files list', () => {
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
      
      const output = stripAnsi(formatTerminal(result));
      expect(output).toContain('Files analyzed: 0');
    });

    it('should show no issues message when no findings', () => {
      const result = createMockResult();
      const output = stripAnsi(formatTerminal(result));
      
      expect(output).toContain('No issues found');
    });

    it('should include analyzed path in footer', () => {
      const result = createMockResult();
      const output = stripAnsi(formatTerminal(result));
      
      expect(output).toContain('Analyzed: /test/project');
    });
  });
});
