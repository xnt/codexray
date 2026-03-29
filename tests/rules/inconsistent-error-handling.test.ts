/**
 * Tests for inconsistent-error-handling rule
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Project, SourceFile } from 'ts-morph';
import { inconsistentErrorHandlingRule } from '../../src/rules/implementations/inconsistent-error-handling.js';
import { generateFindingId, resetFindingIdCounter } from '../../src/rules/registry.js';

describe('inconsistent-error-handling rule', () => {
  let project: Project;
  
  beforeEach(() => {
    project = new Project({ useInMemoryFileSystem: true });
    resetFindingIdCounter();
  });
  
  function createSourceFile(code: string): SourceFile {
    return project.createSourceFile('test.ts', code);
  }
  
  it('should detect mixed error handling strategies', () => {
    const code = `
function getUser(id: string) {
  if (!id) {
    throw new Error('ID required');
  }
  return db.find(id);
}

function findUser(id: string) {
  if (!id) {
    return null;
  }
  return db.find(id);
}
`;
    const sourceFile = createSourceFile(code);
    const result = inconsistentErrorHandlingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].ruleId).toBe('inconsistent-error-handling');
    expect(result.findings[0].metadata?.strategyCount).toBeGreaterThan(1);
  });
  
  it('should not flag consistent error handling', () => {
    const code = `
function getUser(id: string) {
  if (!id) {
    throw new Error('ID required');
  }
  return db.find(id);
}

function deleteUser(id: string) {
  if (!id) {
    throw new Error('ID required');
  }
  return db.delete(id);
}
`;
    const sourceFile = createSourceFile(code);
    const result = inconsistentErrorHandlingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(0);
  });
  
  it('should detect result object pattern', () => {
    const code = `
function createUser(data: unknown) {
  if (!data) {
    return { ok: false, error: 'No data' };
  }
  return { ok: true, data: data };
}

function validateUser(data: unknown) {
  if (!data) {
    throw new Error('No data');
  }
  return true;
}
`;
    const sourceFile = createSourceFile(code);
    const result = inconsistentErrorHandlingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].metadata?.strategies).toContain('result-object');
    expect(result.findings[0].metadata?.strategies).toContain('throw');
  });
  
  it('should detect undefined return strategy', () => {
    const code = `
function fetchUser(id: string) {
  if (!id) {
    return undefined;
  }
  return db.find(id);
}

function saveUser(user: User) {
  if (!user) {
    throw new Error('User required');
  }
  return db.save(user);
}
`;
    const sourceFile = createSourceFile(code);
    const result = inconsistentErrorHandlingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
  });
  
  it('should respect minFunctionCount option', () => {
    const code = `
function getUser(id: string) {
  if (!id) throw new Error('Required');
  return db.find(id);
}

function findUser(id: string) {
  if (!id) return null;
  return db.find(id);
}
`;
    const sourceFile = createSourceFile(code);
    
    // Default minFunctionCount (2) should flag
    const resultDefault = inconsistentErrorHandlingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    expect(resultDefault.findings.length).toBeGreaterThan(0);
    
    // Higher minFunctionCount should not flag
    const resultHigher = inconsistentErrorHandlingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { minFunctionCount: 5 } },
      generateId: generateFindingId
    });
    expect(resultHigher.findings).toHaveLength(0);
  });
  
  it('should not flag files with only one function', () => {
    const code = `
function getUser(id: string) {
  if (!id) throw new Error('Required');
  return db.find(id);
}
`;
    const sourceFile = createSourceFile(code);
    const result = inconsistentErrorHandlingRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(0);
  });
});
