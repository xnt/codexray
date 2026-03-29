/**
 * Rule registry for Codexray
 * 
 * Manages registration and retrieval of rules.
 */

import type { Rule, RuleMetadata, RuleConfig } from './types.js';

/**
 * Global registry for all rules
 */
class RuleRegistry {
  private rules: Map<string, Rule> = new Map();
  
  /**
   * Register a rule
   */
  register(rule: Rule): void {
    if (this.rules.has(rule.id)) {
      throw new Error(`Rule with id "${rule.id}" is already registered`);
    }
    this.rules.set(rule.id, rule);
  }
  
  /**
   * Get a rule by ID
   */
  get(ruleId: string): Rule | undefined {
    return this.rules.get(ruleId);
  }
  
  /**
   * Check if a rule exists
   */
  has(ruleId: string): boolean {
    return this.rules.has(ruleId);
  }
  
  /**
   * Get all registered rules
   */
  getAll(): Rule[] {
    return Array.from(this.rules.values());
  }
  
  /**
   * Get all rule IDs
   */
  getIds(): string[] {
    return Array.from(this.rules.keys());
  }
  
  /**
   * Get metadata for all rules
   */
  getAllMetadata(): RuleMetadata[] {
    return this.getAll().map(rule => ({
      id: rule.id,
      name: rule.name,
      description: rule.description,
      defaultSeverity: rule.defaultSeverity,
      hasAutoFix: 'canAutoFix' in rule && 'generateFix' in rule,
      category: this.getRuleCategory(rule.id)
    }));
  }
  
  /**
   * Get rules by category
   */
  getByCategory(category: RuleMetadata['category']): Rule[] {
    return this.getAll().filter(rule => 
      this.getRuleCategory(rule.id) === category
    );
  }
  
  /**
   * Get enabled rules based on configuration
   */
  getEnabledRules(ruleConfigs: Record<string, RuleConfig> = {}): Rule[] {
    return this.getAll().filter(rule => {
      const config = ruleConfigs[rule.id];
      // Rules are enabled by default unless explicitly disabled
      return config?.enabled !== false;
    });
  }
  
  /**
   * Get rule category based on rule ID
   */
  private getRuleCategory(ruleId: string): RuleMetadata['category'] {
    // Map rule IDs to categories
    if (ruleId.startsWith('no-')) {
      return 'maintainability';
    }
    if (ruleId.includes('max-') || ruleId.includes('complexity')) {
      return 'complexity';
    }
    if (ruleId.startsWith('prefer-')) {
      return 'style';
    }
    return 'maintainability';
  }
  
  /**
   * Clear all registered rules (useful for testing)
   */
  clear(): void {
    this.rules.clear();
  }
}

/**
 * Singleton registry instance
 */
export const ruleRegistry = new RuleRegistry();

/**
 * Register multiple rules at once
 */
export function registerRules(rules: Rule[]): void {
  for (const rule of rules) {
    ruleRegistry.register(rule);
  }
}

/**
 * Create a unique finding ID
 */
let findingIdCounter = 0;
export function generateFindingId(): string {
  return `finding-${++findingIdCounter}`;
}

/**
 * Reset the finding ID counter (useful for testing)
 */
export function resetFindingIdCounter(): void {
  findingIdCounter = 0;
}
