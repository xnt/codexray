/**
 * Tests for max-params rule
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Project, SourceFile } from 'ts-morph';
import { maxParamsRule, DEFAULT_MAX_PARAMS } from '../../src/rules/implementations/max-params.js';
import { generateFindingId, resetFindingIdCounter } from '../../src/rules/registry.js';

describe('max-params rule', () => {
  let project: Project;
  
  beforeEach(() => {
    project = new Project({ useInMemoryFileSystem: true });
    resetFindingIdCounter();
  });
  
  function createSourceFile(code: string): SourceFile {
    return project.createSourceFile('test.ts', code);
  }
  
  it('should detect functions with too many parameters', () => {
    const code = `
function tooManyParams(a: string, b: number, c: boolean, d: object, e: unknown) {
  return { a, b, c, d, e };
}
`;
    const sourceFile = createSourceFile(code);
    const result = maxParamsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxParams: DEFAULT_MAX_PARAMS } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].ruleId).toBe('max-params');
    expect(result.findings[0].symbolName).toBe('tooManyParams');
    expect(result.findings[0].metadata?.paramCount).toBe(5);
  });
  
  it('should not detect functions with acceptable number of parameters', () => {
    const code = `
function goodParams(a: string, b: number, c: boolean) {
  return { a, b, c };
}
`;
    const sourceFile = createSourceFile(code);
    const result = maxParamsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxParams: DEFAULT_MAX_PARAMS } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(0);
  });
  
  it('should detect arrow functions with too many parameters', () => {
    const code = `
const manyParams = (a: string, b: number, c: boolean, d: object, e: unknown, f: string) => {
  return { a, b, c, d, e, f };
};
`;
    const sourceFile = createSourceFile(code);
    const result = maxParamsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxParams: DEFAULT_MAX_PARAMS } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].symbolName).toBe('manyParams');
  });
  
  it('should detect class methods with too many parameters', () => {
    const code = `
class MyClass {
  method(a: string, b: number, c: boolean, d: object, e: unknown) {
    return { a, b, c, d, e };
  }
}
`;
    const sourceFile = createSourceFile(code);
    const result = maxParamsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxParams: DEFAULT_MAX_PARAMS } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].symbolName).toBe('method');
  });
  
  it('should respect custom maxParams option', () => {
    const code = `
function threeParams(a: string, b: number, c: boolean) {
  return { a, b, c };
}
`;
    const sourceFile = createSourceFile(code);
    
    // With default threshold (4), this should not trigger
    const resultDefault = maxParamsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxParams: DEFAULT_MAX_PARAMS } },
      generateId: generateFindingId
    });
    expect(resultDefault.findings).toHaveLength(0);
    
    // With threshold of 2, this should trigger
    const resultCustom = maxParamsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxParams: 2 } },
      generateId: generateFindingId
    });
    expect(resultCustom.findings).toHaveLength(1);
  });
  
  it('should handle functions with no parameters', () => {
    const code = `
function noParams() {
  return 42;
}
`;
    const sourceFile = createSourceFile(code);
    const result = maxParamsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxParams: DEFAULT_MAX_PARAMS } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(0);
  });
});
