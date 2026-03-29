/**
 * Tests for no-large-functions rule
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Project, SourceFile } from 'ts-morph';
import { noLargeFunctionsRule, DEFAULT_MAX_LINES } from '../../src/rules/implementations/no-large-functions.js';
import { generateFindingId, resetFindingIdCounter } from '../../src/rules/registry.js';

describe('no-large-functions rule', () => {
  let project: Project;
  
  beforeEach(() => {
    project = new Project({ useInMemoryFileSystem: true });
    resetFindingIdCounter();
  });
  
  function createSourceFile(code: string): SourceFile {
    return project.createSourceFile('test.ts', code);
  }
  
  it('should detect functions exceeding the line threshold', () => {
    const code = `
function largeFunction() {
  // Line 3
  // Line 4
  // Line 5
  // Line 6
  // Line 7
  // Line 8
  // Line 9
  // Line 10
  // Line 11
  // Line 12
  // Line 13
  // Line 14
  // Line 15
  // Line 16
  // Line 17
  // Line 18
  // Line 19
  // Line 20
  // Line 21
  // Line 22
  // Line 23
  // Line 24
  // Line 25
  // Line 26
  // Line 27
  // Line 28
  // Line 29
  // Line 30
  // Line 31
  // Line 32
  // Line 33
  // Line 34
  // Line 35
  // Line 36
  // Line 37
  // Line 38
  // Line 39
  // Line 40
  // Line 41
  // Line 42
  // Line 43
  // Line 44
  // Line 45
  // Line 46
  // Line 47
  // Line 48
  // Line 49
  // Line 50
  // Line 51
  // Line 52
  // Line 53
}
`;
    const sourceFile = createSourceFile(code);
    const result = noLargeFunctionsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxLines: 10 } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].ruleId).toBe('no-large-functions');
    expect(result.findings[0].symbolName).toBe('largeFunction');
    expect(result.findings[0].severity).toBe('warning');
  });
  
  it('should not detect small functions', () => {
    const code = `
function smallFunction() {
  return 42;
}
`;
    const sourceFile = createSourceFile(code);
    const result = noLargeFunctionsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxLines: DEFAULT_MAX_LINES } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(0);
  });
  
  it('should detect arrow functions', () => {
    const code = `
const largeArrow = () => {
  // Line 3
  // Line 4
  // Line 5
  // Line 6
  // Line 7
  // Line 8
  // Line 9
  // Line 10
  // Line 11
  // Line 12
  // Line 13
  // Line 14
  // Line 15
  // Line 16
  // Line 17
  // Line 18
  // Line 19
  // Line 20
  // Line 21
  // Line 22
  // Line 23
  // Line 24
  // Line 25
  // Line 26
  // Line 27
  // Line 28
  // Line 29
  // Line 30
  // Line 31
  // Line 32
  // Line 33
  // Line 34
  // Line 35
  // Line 36
  // Line 37
  // Line 38
  // Line 39
  // Line 40
  // Line 41
  // Line 42
  // Line 43
  // Line 44
  // Line 45
  // Line 46
  // Line 47
  // Line 48
  // Line 49
  // Line 50
  // Line 51
  // Line 52
  // Line 53
};
`;
    const sourceFile = createSourceFile(code);
    const result = noLargeFunctionsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxLines: 10 } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].symbolName).toBe('largeArrow');
  });
  
  it('should detect methods in classes', () => {
    const code = `
class MyClass {
  largeMethod() {
    // Line 4
    // Line 5
    // Line 6
    // Line 7
    // Line 8
    // Line 9
    // Line 10
    // Line 11
    // Line 12
    // Line 13
    // Line 14
    // Line 15
    // Line 16
    // Line 17
    // Line 18
    // Line 19
    // Line 20
    // Line 21
    // Line 22
    // Line 23
    // Line 24
    // Line 25
    // Line 26
    // Line 27
    // Line 28
    // Line 29
    // Line 30
    // Line 31
    // Line 32
    // Line 33
    // Line 34
    // Line 35
    // Line 36
    // Line 37
    // Line 38
    // Line 39
    // Line 40
    // Line 41
    // Line 42
    // Line 43
    // Line 44
    // Line 45
    // Line 46
    // Line 47
    // Line 48
    // Line 49
    // Line 50
    // Line 51
    // Line 52
    // Line 53
  }
}
`;
    const sourceFile = createSourceFile(code);
    const result = noLargeFunctionsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxLines: 10 } },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].symbolName).toBe('largeMethod');
  });
  
  it('should respect custom maxLines option', () => {
    const code = `
function mediumFunction() {
  // Line 3
  // Line 4
  // Line 5
  // Line 6
  // Line 7
  // Line 8
  // Line 9
  // Line 10
  // Line 11
  // Line 12
}
`;
    const sourceFile = createSourceFile(code);
    
    // With default threshold (50), this should not trigger
    const resultDefault = noLargeFunctionsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxLines: DEFAULT_MAX_LINES } },
      generateId: generateFindingId
    });
    expect(resultDefault.findings).toHaveLength(0);
    
    // With threshold of 5, this should trigger
    const resultCustom = noLargeFunctionsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { maxLines: 5 } },
      generateId: generateFindingId
    });
    expect(resultCustom.findings).toHaveLength(1);
  });
});
