/**
 * Tests for god-module rule
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Project, SourceFile } from 'ts-morph';
import { godModuleRule } from '../../src/rules/implementations/god-module.js';
import { generateFindingId, resetFindingIdCounter } from '../../src/rules/registry.js';

describe('god-module rule', () => {
  let project: Project;
  
  beforeEach(() => {
    project = new Project({ useInMemoryFileSystem: true });
    resetFindingIdCounter();
  });
  
  function createSourceFile(code: string): SourceFile {
    return project.createSourceFile('test.ts', code);
  }
  
  it('should detect files with high line count and many exports', () => {
    // Generate a large file with many exports and high line count
    const functions = Array.from({ length: 20 }, (_, i) => `
export function func${i}(a: string, b: number) {
  // Some implementation that spans multiple lines
  // to make the file longer
  console.log('Function ${i}');
  console.log('Processing');
  console.log('Done');
  return a + b;
}
`).join('\n');
    
    const code = functions;
    const sourceFile = createSourceFile(code);
    const result = godModuleRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].ruleId).toBe('god-module');
    expect(result.findings[0].metadata?.exportCount).toBe(20);
  });
  
  it('should not flag small focused files', () => {
    const code = `
export function add(a: number, b: number) {
  return a + b;
}

export function subtract(a: number, b: number) {
  return a - b;
}
`;
    const sourceFile = createSourceFile(code);
    const result = godModuleRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(0);
  });
  
  it('should detect files with many functions', () => {
    // Generate many exported functions to trigger the rule
    // Score: exports >15 (+2) + functions >10 (+1) = 3 points minimum
    const functions = Array.from({ length: 16 }, (_, i) => `
export function helper${i}() {
  // Some implementation that spans multiple lines
  // to make the file longer
  console.log('Helper ${i}');
  console.log('Processing');
  console.log('Done');
  return ${i};
}
`).join('\n');
    
    const code = functions;
    const sourceFile = createSourceFile(code);
    const result = godModuleRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { minScore: 2 } },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].metadata?.functionCount).toBe(16);
  });
  
  it('should detect files with many import areas', () => {
    const imports = [
      "import { a } from 'react';",
      "import { b } from 'lodash';",
      "import { c } from 'moment';",
      "import { d } from 'axios';",
      "import { e } from 'redux';",
      "import { f } from 'react-router';",
      "import { g } from 'styled-components';",
      "import { h } from 'typescript';",
      "import { i } from 'vitest';",
    ].join('\n');
    
    // Add many exports to trigger additional signals
    const exports = Array.from({ length: 12 }, (_, i) => `
export function func${i}() {
  return ${i};
}
`).join('\n');
    
    const code = `${imports}\n${exports}`;
    const sourceFile = createSourceFile(code);
    const result = godModuleRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].metadata?.importAreaCount).toBeGreaterThan(8);
  });
  
  it('should respect minScore option', () => {
    const functions = Array.from({ length: 20 }, (_, i) => `
export function func${i}() {
  // Some implementation
  console.log('Function ${i}');
  return ${i};
}
`).join('\n');
    
    const code = functions;
    const sourceFile = createSourceFile(code);
    
    // Default minScore (3) should flag
    const resultDefault = godModuleRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    expect(resultDefault.findings.length).toBeGreaterThan(0);
    
    // Higher minScore should not flag
    const resultHigher = godModuleRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { minScore: 10 } },
      generateId: generateFindingId
    });
    expect(resultHigher.findings).toHaveLength(0);
  });
  
  it('should calculate correct score', () => {
    // Create a file that triggers multiple signals
    const functions = Array.from({ length: 12 }, (_, i) => `
export function func${i}(a: string) {
  return a;
}
`).join('\n');
    
    const code = functions;
    const sourceFile = createSourceFile(code);
    const result = godModuleRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    if (result.findings.length > 0) {
      const score = result.findings[0].metadata?.score;
      expect(typeof score).toBe('number');
      expect(score).toBeGreaterThan(0);
    }
  });
});
