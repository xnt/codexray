/**
 * Tests for boolean-parameter-trap rule
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Project, SourceFile } from 'ts-morph';
import { booleanParameterTrapRule } from '../../src/rules/implementations/boolean-parameter-trap.js';
import { generateFindingId, resetFindingIdCounter } from '../../src/rules/registry.js';

describe('boolean-parameter-trap rule', () => {
  let project: Project;
  
  beforeEach(() => {
    project = new Project({ useInMemoryFileSystem: true });
    resetFindingIdCounter();
  });
  
  function createSourceFile(code: string): SourceFile {
    return project.createSourceFile('test.ts', code);
  }
  
  it('should detect boolean parameters', () => {
    const code = `
function createUser(name: string, isAdmin: boolean) {
  return { name, isAdmin };
}
`;
    const sourceFile = createSourceFile(code);
    const result = booleanParameterTrapRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].ruleId).toBe('boolean-parameter-trap');
    expect(result.findings[0].metadata?.parameterName).toBe('isAdmin');
  });
  
  it('should detect parameters with boolean default values', () => {
    const code = `
function fetchData(url: string, useCache = true) {
  return fetch(url);
}
`;
    const sourceFile = createSourceFile(code);
    const result = booleanParameterTrapRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].metadata?.parameterName).toBe('useCache');
  });
  
  it('should not flag non-boolean parameters', () => {
    const code = `
function createUser(name: string, age: number, email: string) {
  return { name, age, email };
}
`;
    const sourceFile = createSourceFile(code);
    const result = booleanParameterTrapRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(0);
  });
  
  it('should detect flag-like parameter names', () => {
    const code = `
function processItems(items: string[], shouldSkip: boolean) {
  return items.filter(i => !shouldSkip || i.length > 0);
}
`;
    const sourceFile = createSourceFile(code);
    const result = booleanParameterTrapRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].metadata?.isFlagLikeName).toBe(true);
  });
  
  it('should respect minPosition option', () => {
    const code = `
function configure(name: string, enabled: boolean) {
  return { name, enabled };
}
`;
    const sourceFile = createSourceFile(code);
    
    // With minPosition 1, the boolean at position 1 should be flagged
    const result1 = booleanParameterTrapRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { minPosition: 1 } },
      generateId: generateFindingId
    });
    expect(result1.findings.length).toBe(1);
    
    // With minPosition 2, the boolean at position 1 should not be flagged
    const result2 = booleanParameterTrapRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { minPosition: 2 } },
      generateId: generateFindingId
    });
    expect(result2.findings).toHaveLength(0);
  });
});
