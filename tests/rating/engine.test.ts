/**
 * Tests for the rating engine
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { calculateRating, getGradeColor, getGradeDescription } from '../../src/rating/engine.js';
import type { Finding, Confidence } from '../../src/findings/types.js';
import type { RuleCategory } from '../../src/rules/types.js';
import { ruleRegistry, resetFindingIdCounter } from '../../src/rules/registry.js';
import { builtInRules } from '../../src/rules/implementations/index.js';

// Register rules for testing
beforeEach(() => {
  ruleRegistry.clear();
  resetFindingIdCounter();
  builtInRules.forEach(rule => ruleRegistry.register(rule));
});

describe('calculateRating', () => {
  it('should return perfect score for no findings', () => {
    const result = calculateRating([], 10);
    
    expect(result.finalScore).toBe(100);
    expect(result.grade).toBe('A');
    expect(result.totalFindings).toBe(0);
  });

  it('should calculate score with base penalties', () => {
    const findings: Finding[] = [
      createFinding('no-large-functions', 'warning', 'high', 'complexity', 6),
      createFinding('max-params', 'warning', 'high', 'complexity', 5)
    ];
    
    const result = calculateRating(findings, 10);
    
    expect(result.finalScore).toBeLessThan(100);
    expect(result.totalBasePenalty).toBeGreaterThan(0);
    expect(result.topContributingRules).toHaveLength(2);
  });

  it('should apply diminishing returns for repeated violations', () => {
    // Create 5 findings of the same rule in the same file
    const findings: Finding[] = Array(5).fill(null).map((_, i) => 
      createFinding('no-large-functions', 'warning', 'high', 'complexity', 6, 'src/test.ts', `finding-${i}`)
    );
    
    const result = calculateRating(findings, 1);
    
    // After 3 violations, diminishing returns should apply
    expect(result.diminishingReturnsAdjustment).toBeGreaterThan(0);
    expect(result.topContributingRules[0].diminishingReturnsApplied).toBe(true);
  });

  it('should detect hotspot files', () => {
    // Create many findings in a single file using real registered rules
    const findings: Finding[] = Array(6).fill(null).map((_, i) => 
      createFinding(
        i % 2 === 0 ? 'no-large-functions' : 'max-params', 
        'warning', 
        'high', 
        'complexity', 
        5, 
        'src/hotspot.ts', 
        `finding-${i}`
      )
    );
    
    const result = calculateRating(findings, 5);
    
    expect(result.hotspotFiles.length).toBeGreaterThan(0);
    // The hotspot file should be detected with 6 findings
    const hotspotFile = result.hotspotFiles.find(f => f.filePath === 'src/hotspot.ts');
    expect(hotspotFile).toBeDefined();
    expect(hotspotFile!.findingCount).toBe(6);
  });

  it('should apply systemic breadth penalty for multiple categories', () => {
    const findings: Finding[] = [
      createFinding('no-large-functions', 'warning', 'high', 'complexity', 6),
      createFinding('prefer-early-return', 'info', 'medium', 'style', 2),
      createFinding('god-module', 'warning', 'medium', 'architecture', 10)
    ];
    
    const result = calculateRating(findings, 10);
    
    // Should have violations in at least 3 categories
    const categoriesWithViolations = result.categorySummaries.filter(c => c.rulesViolated > 0);
    expect(categoriesWithViolations.length).toBeGreaterThanOrEqual(3);
    
    // At least one should contribute to breadth penalty
    expect(result.categorySummaries.some(c => c.contributesToBreadthPenalty)).toBe(true);
  });

  it('should apply critical rule cap', () => {
    // God module is a critical rule with score cap of 70
    const findings: Finding[] = [
      createFinding('god-module', 'warning', 'medium', 'architecture', 10)
    ];
    
    const result = calculateRating(findings, 10);
    
    expect(result.criticalViolations).toBeGreaterThan(0);
    expect(result.criticalRuleCap).toBe(70);
    expect(result.finalScore).toBeLessThanOrEqual(70);
  });

  it('should calculate correct grades', () => {
    expect(calculateRating([], 10).grade).toBe('A');
    
    const minorIssues: Finding[] = [
      createFinding('prefer-early-return', 'info', 'medium', 'style', 2)
    ];
    expect(calculateRating(minorIssues, 10).grade).toBe('A');
  });

  it('should include penalty rationales', () => {
    const findings: Finding[] = [
      createFinding('god-module', 'warning', 'medium', 'architecture', 10)
    ];
    
    const result = calculateRating(findings, 10);
    
    expect(result.penaltyRationales.length).toBeGreaterThan(0);
    expect(result.penaltyRationales.some(r => r.type === 'critical-rule-cap')).toBe(true);
  });

  it('should track file statistics correctly', () => {
    const findings: Finding[] = [
      createFinding('no-large-functions', 'warning', 'high', 'complexity', 6, 'src/a.ts'),
      createFinding('max-params', 'warning', 'high', 'complexity', 5, 'src/b.ts')
    ];
    
    const result = calculateRating(findings, 10);
    
    expect(result.filesAnalyzed).toBe(10);
    expect(result.filesWithFindings).toBe(2);
    expect(result.totalFindings).toBe(2);
  });
});

describe('getGradeColor', () => {
  it('should return color codes for all grades', () => {
    expect(getGradeColor('A')).toContain('32'); // Green
    expect(getGradeColor('B')).toContain('36'); // Cyan
    expect(getGradeColor('C')).toContain('33'); // Yellow
    expect(getGradeColor('D')).toContain('35'); // Magenta
    expect(getGradeColor('F')).toContain('31'); // Red
  });
});

describe('getGradeDescription', () => {
  it('should return descriptions for all grades', () => {
    expect(getGradeDescription('A')).toContain('Excellent');
    expect(getGradeDescription('B')).toContain('Good');
    expect(getGradeDescription('C')).toContain('Acceptable');
    expect(getGradeDescription('D')).toContain('Poor');
    expect(getGradeDescription('F')).toContain('Critical');
  });
});

// Helper function to create test findings
function createFinding(
  ruleId: string,
  severity: 'error' | 'warning' | 'info' | 'hint',
  confidence: Confidence,
  category: RuleCategory,
  baseWeight: number,
  filePath: string = 'src/test.ts',
  id: string = 'finding-1'
): Finding {
  return {
    id,
    ruleId,
    severity,
    confidence,
    filePath,
    title: `Test finding for ${ruleId}`,
    message: 'Test message',
    range: {
      startLine: 1,
      startColumn: 0,
      endLine: 1,
      endColumn: 10
    }
  };
}
