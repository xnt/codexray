/**
 * Tests for switch-wants-polymorphism rule
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Project, SourceFile } from 'ts-morph';
import { switchWantsPolymorphismRule } from '../../src/rules/implementations/switch-wants-polymorphism.js';
import { generateFindingId, resetFindingIdCounter } from '../../src/rules/registry.js';

describe('switch-wants-polymorphism rule', () => {
  let project: Project;
  
  beforeEach(() => {
    project = new Project({ useInMemoryFileSystem: true });
    resetFindingIdCounter();
  });
  
  function createSourceFile(code: string): SourceFile {
    return project.createSourceFile('test.ts', code);
  }
  
  it('should detect switch on type discriminant', () => {
    const code = `
function processShape(shape: Shape) {
  switch (shape.type) {
    case 'circle':
      return Math.PI * shape.radius * shape.radius;
    case 'rectangle':
      return shape.width * shape.height;
    case 'triangle':
      return 0.5 * shape.base * shape.height;
  }
}
`;
    const sourceFile = createSourceFile(code);
    const result = switchWantsPolymorphismRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].ruleId).toBe('switch-wants-polymorphism');
    expect(result.findings[0].metadata?.isTypeDiscriminant).toBe(true);
  });
  
  it('should detect switch with similar case structures', () => {
    const code = `
function handleAction(action: string, data: unknown) {
  let result: string;
  switch (action) {
    case 'create':
      result = createItem(data);
      break;
    case 'update':
      result = updateItem(data);
      break;
    case 'delete':
      result = deleteItem(data);
      break;
  }
  return result;
}
`;
    const sourceFile = createSourceFile(code);
    const result = switchWantsPolymorphismRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].metadata?.caseCount).toBe(3);
  });
  
  it('should detect repeated assignment targets', () => {
    const code = `
function processEvent(event: Event) {
  let message: string;
  switch (event.type) {
    case 'click':
      message = 'User clicked';
      break;
    case 'hover':
      message = 'User hovered';
      break;
    case 'scroll':
      message = 'User scrolled';
      break;
  }
  return message;
}
`;
    const sourceFile = createSourceFile(code);
    const result = switchWantsPolymorphismRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].metadata?.repeatedAssignmentTarget).toBe('message');
  });
  
  it('should not flag small switches', () => {
    const code = `
function getColor(status: string) {
  switch (status) {
    case 'active':
      return 'green';
    default:
      return 'gray';
  }
}
`;
    const sourceFile = createSourceFile(code);
    const result = switchWantsPolymorphismRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings).toHaveLength(0);
  });
  
  it('should respect minCases option', () => {
    const code = `
function process(type: string) {
  switch (type) {
    case 'a': return 1;
    case 'b': return 2;
    case 'c': return 3;
  }
}
`;
    const sourceFile = createSourceFile(code);
    
    // Default minCases (3) should flag
    const resultDefault = switchWantsPolymorphismRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    expect(resultDefault.findings.length).toBeGreaterThan(0);
    
    // Higher minCases should not flag
    const resultHigher = switchWantsPolymorphismRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { minCases: 5 } },
      generateId: generateFindingId
    });
    expect(resultHigher.findings).toHaveLength(0);
  });
  
  it('should detect kind discriminant', () => {
    const code = `
function handleNode(node: ASTNode) {
  switch (node.kind) {
    case 'literal':
      return node.value;
    case 'identifier':
      return node.name;
    case 'call':
      return evaluateCall(node);
    case 'binary':
      return evaluateBinary(node);
  }
}
`;
    const sourceFile = createSourceFile(code);
    const result = switchWantsPolymorphismRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].metadata?.isTypeDiscriminant).toBe(true);
  });
});
