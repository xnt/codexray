/**
 * switch-wants-polymorphism rule
 * 
 * Detects switch statements that would be better expressed as polymorphic
 * behavior or handler maps. Looks for:
 * - Type-like discriminants (type, kind, status, etc.)
 * - 3+ cases with similar structure
 * - Repeated assignment targets across cases
 */

import { Node, SwitchStatement } from 'ts-morph';
import type { Rule, RuleContext, RuleResult } from '../types.js';
import type { Finding } from '../../findings/types.js';
import { analyzeSwitchPolymorphism, isTypeLikeDiscriminant } from '../../utils/scoring-helpers.js';

export interface SwitchWantsPolymorphismOptions {
  /** Minimum number of cases to consider (default: 3) */
  minCases?: number;
  /** Minimum structural similarity threshold (0-1, default: 0.6) */
  minStructuralSimilarity?: number;
}

function createFinding(
  switchStmt: SwitchStatement,
  context: RuleContext,
  analysis: {
    discriminantName: string;
    caseCount: number;
    structuralSimilarity: number;
    repeatedAssignmentTarget: string | undefined;
  }
): Finding {
  const startLine = switchStmt.getStartLineNumber();
  const endLine = switchStmt.getEndLineNumber();
  
  const isTypeDiscriminant = isTypeLikeDiscriminant(analysis.discriminantName);
  
  let suggestion = 'Consider using a handler map or strategy pattern';
  if (isTypeDiscriminant) {
    suggestion = 'Consider using polymorphism or a handler map keyed by type';
  }
  
  return {
    id: context.generateId(),
    ruleId: 'switch-wants-polymorphism',
    severity: context.config.severity ?? 'info',
    confidence: 'medium',
    magnitude: {
      value: analysis.caseCount,
      threshold: 3,
      unit: 'cases',
      severityRatio: analysis.caseCount / 3
    },
    title: `Switch statement on "${analysis.discriminantName}" might benefit from polymorphism`,
    message: `This switch has ${analysis.caseCount} cases with ${Math.round(analysis.structuralSimilarity * 100)}% structural similarity. ` +
      `${suggestion}. ` +
      `${analysis.repeatedAssignmentTarget ? `The variable "${analysis.repeatedAssignmentTarget}" is assigned in multiple cases, suggesting a common interface.` : ''}`,
    filePath: context.filePath,
    symbolName: analysis.discriminantName,
    range: {
      startLine,
      startColumn: switchStmt.getStart() - switchStmt.getStartLineNumber(),
      endLine,
      endColumn: switchStmt.getEnd() - switchStmt.getEndLineNumber()
    },
    suggestedActions: [
      {
        description: 'Replace with a handler map: const handlers = { case1: () => ..., case2: () => ... }',
        priority: 'high'
      },
      {
        description: 'Consider the strategy pattern if cases represent algorithms',
        priority: 'medium'
      },
      {
        description: 'Use polymorphism if switching on type/kind discriminants',
        priority: isTypeDiscriminant ? 'high' : 'low'
      }
    ],
    metadata: {
      discriminantName: analysis.discriminantName,
      caseCount: analysis.caseCount,
      structuralSimilarity: analysis.structuralSimilarity,
      repeatedAssignmentTarget: analysis.repeatedAssignmentTarget,
      isTypeDiscriminant
    }
  };
}

export const switchWantsPolymorphismRule: Rule = {
  id: 'switch-wants-polymorphism',
  name: 'Switch Wants Polymorphism',
  description: 'Detects switch statements that might be better as handler maps or polymorphism',
  defaultSeverity: 'info',
  defaultConfig: {
    enabled: true,
    options: {
      minCases: 3,
      minStructuralSimilarity: 0.6
    }
  },
  ratingMetadata: {
    category: 'style',
    baseWeight: 3,
    isCritical: false,
    defaultConfidence: 'medium',
    supportsMagnitude: true,
    diminishingReturnsThreshold: 3
  },
  
  check(context: RuleContext): RuleResult {
    const findings: Finding[] = [];
    const minCases = (context.config.options?.minCases as number) ?? 3;
    const minStructuralSimilarity = (context.config.options?.minStructuralSimilarity as number) ?? 0.6;
    
    // Find all switch statements in the file
    context.sourceFile.forEachDescendant(node => {
      if (Node.isSwitchStatement(node)) {
        const analysis = analyzeSwitchPolymorphism(node);
        
        // Check if this switch meets the criteria
        if (analysis.caseCount >= minCases) {
          // Flag if either:
          // 1. It's a type-like discriminant
          // 2. It has high structural similarity
          // 3. It has a repeated assignment target
          const isTypeDiscriminant = isTypeLikeDiscriminant(analysis.discriminantName);
          const hasSimilarStructure = analysis.structuralSimilarity >= minStructuralSimilarity;
          const hasRepeatedTarget = analysis.repeatedAssignmentTarget !== undefined;
          
          if (isTypeDiscriminant || hasSimilarStructure || hasRepeatedTarget) {
            findings.push(createFinding(node, context, analysis));
          }
        }
      }
    });
    
    return { findings };
  }
};
