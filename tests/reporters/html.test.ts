/**
 * Tests for HTML reporter
 */

import { describe, it, expect } from 'vitest';
import { formatHtml } from '../../src/reporters/html.js';
import type { FindingsResult } from '../../src/findings/types.js';

const mockResult: FindingsResult = {
  findings: [
    {
      id: '1',
      ruleId: 'no-large-functions',
      severity: 'warning',
      confidence: 'high',
      title: 'Function is too large',
      message: 'Function has 60 lines',
      filePath: 'src/test.ts',
      range: { startLine: 1, startColumn: 0, endLine: 60, endColumn: 1 },
      magnitude: { value: 60, threshold: 50, unit: 'lines', severityRatio: 1.2 }
    }
  ],
  summary: {
    total: 1,
    bySeverity: { error: 0, warning: 1, info: 0, hint: 0 },
    byRule: { 'no-large-functions': 1 },
    filesAnalyzed: 1,
    filesWithIssues: 1
  },
  scannedFiles: ['src/test.ts'],
  timestamp: new Date().toISOString(),
  analyzedPath: '/test',
  rating: {
    baseScore: 100,
    totalBasePenalty: 30,
    diminishingReturnsAdjustment: 0,
    hotspotPenalty: 0,
    systemicBreadthPenalty: 0,
    finalScore: 70,
    grade: 'C',
    topContributingRules: [],
    hotspotFiles: [],
    categorySummaries: [],
    penaltyRationales: [],
    filesAnalyzed: 1,
    filesWithFindings: 1,
    totalFindings: 1,
    criticalViolations: 0
  }
};

describe('formatHtml', () => {
  it('should generate valid HTML', () => {
    const html = formatHtml(mockResult);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<html');
    expect(html).toContain('</html>');
  });

  it('should include report title', () => {
    const html = formatHtml(mockResult, { title: 'My Report' });
    expect(html).toContain('My Report');
    expect(html).toContain('<title>My Report</title>');
  });

  it('should include grade badge', () => {
    const html = formatHtml(mockResult);
    expect(html).toContain('grade-c');
    expect(html).toContain('C');
  });

  it('should include Chart.js when charts enabled', () => {
    const html = formatHtml(mockResult, { includeCharts: true });
    expect(html).toContain('chart.js');
    expect(html).toContain('severityChart');
  });

  it('should not include Chart.js when charts disabled', () => {
    const html = formatHtml(mockResult, { includeCharts: false });
    expect(html).not.toContain('chart.js');
  });

  it('should include JIRA templates when enabled', () => {
    const html = formatHtml(mockResult, { includeJiraTemplates: true });
    expect(html).toContain('Tech Debt Templates');
    expect(html).toContain('Epic Template');
  });

  it('should not include JIRA templates when disabled', () => {
    const html = formatHtml(mockResult, { includeJiraTemplates: false });
    expect(html).not.toContain('Tech Debt Templates');
  });

  it('should escape HTML in findings', () => {
    const resultWithHtml: FindingsResult = {
      ...mockResult,
      findings: [{
        ...mockResult.findings[0],
        title: '<script>alert("xss")</script>'
      }]
    };
    const html = formatHtml(resultWithHtml);
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>alert');
  });

  it('should include rule catalog links', () => {
    const html = formatHtml(mockResult, { ruleCatalogUrl: 'https://docs.example.com/rules' });
    expect(html).toContain('https://docs.example.com/rules/no-large-functions');
  });

  it('should render findings with correct severity styling', () => {
    const html = formatHtml(mockResult);
    expect(html).toContain('severity-badge');
    expect(html).toContain('warning');
  });

  it('should include magnitude visualization when present', () => {
    const html = formatHtml(mockResult);
    expect(html).toContain('magnitude-bar');
    expect(html).toContain('60 lines');
  });

  it('should include individual finding tickets', () => {
    const html = formatHtml(mockResult, { includeJiraTemplates: true });
    expect(html).toContain('Individual Finding Tickets');
    expect(html).toContain('template-index');
    expect(html).toContain('[Tech Debt]');
  });

  it('should include finding-specific JIRA content', () => {
    const html = formatHtml(mockResult, { includeJiraTemplates: true });
    expect(html).toContain('h2. Location');
    expect(html).toContain('h2. Acceptance Criteria');
    expect(html).toContain('h2. Auto-fix Available');
  });
});
