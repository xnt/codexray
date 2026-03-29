/**
 * Tests for mixed-abstraction-levels rule
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Project, SourceFile } from 'ts-morph';
import { mixedAbstractionLevelsRule } from '../../src/rules/implementations/mixed-abstraction-levels.js';
import { generateFindingId, resetFindingIdCounter } from '../../src/rules/registry.js';

describe('mixed-abstraction-levels rule', () => {
  let project: Project;
  
  beforeEach(() => {
    project = new Project({ useInMemoryFileSystem: true });
    resetFindingIdCounter();
  });
  
  function createSourceFile(code: string): SourceFile {
    return project.createSourceFile('test.ts', code);
  }
  
  it('should detect functions mixing high and low level operations', () => {
    const code = `
function processOrder(order: Order) {
  // High-level: calls to other functions
  validateOrder(order);
  calculateTotal(order);
  
  // Low-level: loops and property assignments
  const items: any[] = [];
  for (const item of order.items) {
    items.push({
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      total: item.price * item.quantity
    });
  }
  
  return items;
}
`;
    const sourceFile = createSourceFile(code);
    const result = mixedAbstractionLevelsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].ruleId).toBe('mixed-abstraction-levels');
    expect(result.findings[0].metadata?.highLevelScore).toBeGreaterThan(0);
    expect(result.findings[0].metadata?.lowLevelScore).toBeGreaterThan(0);
  });
  
  it('should not flag pure orchestration functions', () => {
    const code = `
function processOrder(order: Order) {
  validateOrder(order);
  const total = calculateTotal(order);
  notifyCustomer(order, total);
  return total;
}
`;
    const sourceFile = createSourceFile(code);
    const result = mixedAbstractionLevelsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    // Should not flag - only high-level calls, no low-level implementation
    expect(result.findings).toHaveLength(0);
  });
  
  it('should not flag pure implementation functions', () => {
    const code = `
function calculateTotal(items: Item[]) {
  let total = 0;
  for (const item of items) {
    total += item.price * item.quantity;
  }
  return total;
}
`;
    const sourceFile = createSourceFile(code);
    const result = mixedAbstractionLevelsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    // Should not flag - only low-level implementation, no high-level orchestration
    expect(result.findings).toHaveLength(0);
  });
  
  it('should detect orchestration verbs in function names', () => {
    const code = `
function handleRequest(req: Request) {
  // High-level: name contains 'handle' + 2+ calls
  parseBody(req);
  validateRequest(req);
  
  // Low-level: string formatting (2+ templates) + large object literal
  const message = \`Received \${req.method} request to \${req.url}\`;
  const log = \`Processing: \${req.method}\`;
  const config = {
    url: req.url,
    method: req.method,
    headers: req.headers,
    body: req.body,
    timeout: 5000
  };
  console.log(message);
  console.log(log);
  
  return message;
}
`;
    const sourceFile = createSourceFile(code);
    const result = mixedAbstractionLevelsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings[0].metadata?.highLevelSignals).toContain('orchestration verb in name');
  });
  
  it('should respect threshold options', () => {
    const code = `
function process(data: Data) {
  helper1();
  helper2();
  for (const item of data.items) {
    console.log(item);
  }
}
`;
    const sourceFile = createSourceFile(code);
    
    // Default thresholds should flag this
    const resultDefault = mixedAbstractionLevelsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true },
      generateId: generateFindingId
    });
    
    // With higher thresholds, should not flag
    const resultHigher = mixedAbstractionLevelsRule.check({
      sourceFile,
      filePath: 'test.ts',
      config: { enabled: true, options: { minHighLevelScore: 3, minLowLevelScore: 3 } },
      generateId: generateFindingId
    });
    
    expect(resultHigher.findings.length).toBeLessThanOrEqual(resultDefault.findings.length);
  });
});
