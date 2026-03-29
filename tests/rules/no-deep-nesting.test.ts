/**
 * Tests for no-deep-nesting rule
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Project, SourceFile } from 'ts-morph';
import { noDeepNestingRule, DEFAULT_MAX_DEPTH } from '../../src/rules/implementations/no-deep-nesting.js';
import { generateFindingId, resetFindingIdCounter } from '../../src/rules/registry.js';

describe('no-deep-nesting rule', () => {
  let project: Project;
  
  beforeEach(() => {
    project = new Project({ useInMemoryFileSystem: true });
    resetFindingIdCounter();
  });
  
  function createSourceFile(code: string): SourceFile {
    return project.createSourceFile('test.ts', code);
  }
  
  it('should detect functions with deep nesting', () => {
    const code = `
function deeplyNested(x: unknown) {
  if (x) {
    if (typeof x === 'object') {
      if (x !== null) {
        if ('value' in x) {
          if ((x as any).value > 0) {
            return 'positive';
          }
        }
      }
    }
  }
  return 'other';
}
`;
    const sourceFile = createSourceFile(code);
    const result = noDeepNestingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxDepth: 3 } },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].ruleId).toBe('no-deep-nesting');
    expect(result.findings[0].symbolName).toBe('deeplyNested');
  });
  
  it('should not detect functions with acceptable nesting', () => {
    const code = `
function shallowNesting(x: unknown) {
  if (x) {
    if (typeof x === 'object') {
      return 'object';
    }
  }
  return 'other';
}
`;
    const sourceFile = createSourceFile(code);
    const result = noDeepNestingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxDepth: DEFAULT_MAX_DEPTH } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(0);
  });
  
  it('should count different types of control flow', () => {
    const code = `
function mixedNesting(items: unknown[]) {
  if (items.length > 0) {
    for (const item of items) {
      if (item) {
        switch (typeof item) {
          case 'string':
            if (item.length > 0) {
              return item;
            }
        }
      }
    }
  }
  return null;
}
`;
    const sourceFile = createSourceFile(code);
    const result = noDeepNestingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxDepth: 3 } },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
  });
  
  it('should respect custom maxDepth option', () => {
    const code = `
function nested(x: unknown) {
  if (x) {
    if (typeof x === 'object') {
      return 'object';
    }
  }
  return 'other';
}
`;
    const sourceFile = createSourceFile(code);
    
    // With default threshold (4), this should not trigger
    const resultDefault = noDeepNestingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxDepth: DEFAULT_MAX_DEPTH } },
      generateId: generateFindingId
    });
    expect(resultDefault.findings).toHaveLength(0);
    
    // With threshold of 1, this should trigger
    const resultCustom = noDeepNestingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxDepth: 1 } },
      generateId: generateFindingId
    });
    expect(resultCustom.findings).toHaveLength(1);
  });
  
  it('should handle functions with no nesting', () => {
    const code = `
function noNesting(x: number) {
  return x * 2;
}
`;
    const sourceFile = createSourceFile(code);
    const result = noDeepNestingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxDepth: DEFAULT_MAX_DEPTH } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(0);
  });
});
