/**
 * Root-cause inference patterns for the refactor planner.
 *
 * Each pattern is a heuristic that looks at rule-ID combinations
 * inside a cluster and produces higher-level refactoring advice
 * that goes beyond what individual findings say.
 *
 * New patterns can be added here without touching the rest of the
 * planner pipeline.
 */

import type { FindingCluster, InferencePattern, InferenceResult } from './types.js';

// ---------------------------------------------------------------------------
// Helper – check if a cluster contains certain rules
// ---------------------------------------------------------------------------

function hasRule(ruleCounts: Record<string, number>, ruleId: string): boolean {
  return (ruleCounts[ruleId] ?? 0) > 0;
}

function hasAnyRule(ruleCounts: Record<string, number>, ruleIds: string[]): boolean {
  return ruleIds.some((id) => hasRule(ruleCounts, id));
}

function hasAllRules(ruleCounts: Record<string, number>, ruleIds: string[]): boolean {
  return ruleIds.every((id) => hasRule(ruleCounts, id));
}

// ---------------------------------------------------------------------------
// Pattern: Complexity Entanglement
//   no-large-functions + mixed-abstraction-levels → extract orchestration
// ---------------------------------------------------------------------------

const complexityEntanglement: InferencePattern = {
  name: 'complexity-entanglement',
  label: 'Complexity Entanglement',

  matches(_cluster, ruleCounts) {
    return hasAllRules(ruleCounts, ['no-large-functions', 'mixed-abstraction-levels']);
  },

  infer(_cluster, ruleCounts) {
    const fnCount = ruleCounts['no-large-functions'] ?? 0;
    const mixedCount = ruleCounts['mixed-abstraction-levels'] ?? 0;
    return {
      rationale:
        `This area mixes high-level orchestration with low-level implementation details ` +
        `(${fnCount} oversized function(s) and ${mixedCount} mixed-abstraction finding(s)). ` +
        `The root cause is likely that orchestration logic and implementation are entangled ` +
        `in the same function bodies.`,
      steps: [
        'Identify the high-level orchestration flow in each large function',
        'Extract low-level implementation details into focused helper functions',
        'Create a clear separation between "what to do" (orchestration) and "how to do it" (implementation)',
        'Consider introducing a pipeline or strategy pattern if the orchestration is complex',
        'Verify that each resulting function operates at a single abstraction level',
      ],
      confidence: 0.85,
      impact: 'high',
    };
  },
};

// ---------------------------------------------------------------------------
// Pattern: Flag-Driven Branching
//   boolean-parameter-trap + (no-deep-nesting | no-large-functions) →
//     replace flags with explicit modes
// ---------------------------------------------------------------------------

const flagDrivenBranching: InferencePattern = {
  name: 'flag-driven-branching',
  label: 'Flag-Driven Branching',

  matches(_cluster, ruleCounts) {
    return (
      hasRule(ruleCounts, 'boolean-parameter-trap') &&
      hasAnyRule(ruleCounts, ['no-deep-nesting', 'no-large-functions'])
    );
  },

  infer(_cluster, ruleCounts) {
    const boolCount = ruleCounts['boolean-parameter-trap'] ?? 0;
    const nestCount = ruleCounts['no-deep-nesting'] ?? 0;
    const sizeCount = ruleCounts['no-large-functions'] ?? 0;

    const secondary =
      nestCount > 0 && sizeCount > 0
        ? `deep nesting (${nestCount}) and oversized functions (${sizeCount})`
        : nestCount > 0
          ? `deep nesting (${nestCount} finding(s))`
          : `oversized functions (${sizeCount} finding(s))`;

    return {
      rationale:
        `Boolean parameters (${boolCount} trap(s)) combined with ${secondary} ` +
        `suggest that flags are driving complex internal branching. ` +
        `Replacing flag parameters with explicit mode variants or separate functions ` +
        `will flatten the control flow and improve call-site readability.`,
      steps: [
        'Audit each boolean parameter to understand the distinct behaviours it controls',
        'For each flag, create separate named functions or a discriminated mode enum',
        'Replace internal branching (if/switch on flag) with the new explicit variants',
        'Update call sites to use the explicit API',
        'Remove the original boolean-parameterised function once all callers are migrated',
      ],
      confidence: 0.8,
      impact: 'medium',
    };
  },
};

// ---------------------------------------------------------------------------
// Pattern: Inconsistent Error Strategy
//   inconsistent-error-handling (especially across a file or module)
// ---------------------------------------------------------------------------

const inconsistentErrors: InferencePattern = {
  name: 'inconsistent-error-strategy',
  label: 'Inconsistent Error Strategy',

  matches(_cluster, ruleCounts) {
    return (ruleCounts['inconsistent-error-handling'] ?? 0) >= 1;
  },

  infer(cluster, ruleCounts) {
    const count = ruleCounts['inconsistent-error-handling'] ?? 0;
    const scope = cluster.scope.type === 'file' ? 'this module' : 'these modules';
    return {
      rationale:
        `Error handling across ${scope} is inconsistent (${count} finding(s)). ` +
        `Mixed strategies (throw / null-return / result objects) make the codebase ` +
        `harder to reason about and increase the risk of unhandled errors propagating.`,
      steps: [
        'Choose a single error handling strategy for this module boundary (throw, Result type, or null-return)',
        'Refactor all functions at the module boundary to use the chosen strategy',
        'Add a shared error-handling utility if using Result types',
        'Document the chosen strategy in a module-level comment or CONTRIBUTING guide',
        'Add tests that validate error paths consistently',
      ],
      confidence: 0.75,
      impact: 'medium',
    };
  },
};

// ---------------------------------------------------------------------------
// Pattern: God Module Decomposition
//   god-module (+ optional other findings)
// ---------------------------------------------------------------------------

const godModuleDecomposition: InferencePattern = {
  name: 'god-module-decomposition',
  label: 'God Module Decomposition',

  matches(_cluster, ruleCounts) {
    return hasRule(ruleCounts, 'god-module');
  },

  infer(_cluster, ruleCounts) {
    const otherRuleCount = Object.keys(ruleCounts).filter(
      (r) => r !== 'god-module' && (ruleCounts[r] ?? 0) > 0,
    ).length;

    const extra =
      otherRuleCount > 0
        ? ` This module also triggers ${otherRuleCount} other rule type(s), ` +
          `confirming that it has accumulated too many responsibilities.`
        : '';

    return {
      rationale:
        `This module has grown beyond a maintainable size and is flagged as a god module.${extra} ` +
        `Large modules create merge conflicts, hinder comprehension, and resist unit testing.`,
      steps: [
        'Map the distinct responsibilities currently in this module',
        'Group related functions/types into cohesive sub-modules',
        'Extract each group into its own file with a clear single responsibility',
        'Create an index barrel file to preserve the public API during migration',
        'Update import paths across the codebase',
        'Add module-level documentation explaining each new module\'s purpose',
      ],
      confidence: 0.9,
      impact: 'high',
    };
  },
};

// ---------------------------------------------------------------------------
// Pattern: Switch / Polymorphism Opportunity
//   switch-wants-polymorphism (+ optionally no-large-functions)
// ---------------------------------------------------------------------------

const switchPolymorphism: InferencePattern = {
  name: 'switch-polymorphism',
  label: 'Switch → Polymorphism',

  matches(_cluster, ruleCounts) {
    return hasRule(ruleCounts, 'switch-wants-polymorphism');
  },

  infer(_cluster, ruleCounts) {
    const switchCount = ruleCounts['switch-wants-polymorphism'] ?? 0;
    const hasLarge = hasRule(ruleCounts, 'no-large-functions');
    const extra = hasLarge
      ? ' The affected functions are also oversized, reinforcing the need for decomposition.'
      : '';

    return {
      rationale:
        `${switchCount} switch statement(s) in this area would benefit from a polymorphic design.${extra} ` +
        `Replacing switch/case with a strategy or visitor pattern will make adding new ` +
        `variants easier and reduce the risk of missing a case.`,
      steps: [
        'Identify the discriminant value driving each switch statement',
        'Define an interface or abstract class for the variant behaviour',
        'Implement one concrete class/function per case',
        'Replace the switch with a registry or map-based dispatch',
        'Write tests for each variant independently',
      ],
      confidence: 0.8,
      impact: 'medium',
    };
  },
};

// ---------------------------------------------------------------------------
// Pattern: Accumulated Complexity
//   no-deep-nesting + no-large-functions + max-params (3+ rules together)
// ---------------------------------------------------------------------------

const accumulatedComplexity: InferencePattern = {
  name: 'accumulated-complexity',
  label: 'Accumulated Complexity',

  matches(_cluster, ruleCounts) {
    const complexityRules = [
      'no-large-functions',
      'no-deep-nesting',
      'max-params',
      'prefer-early-return',
    ];
    const matched = complexityRules.filter((r) => hasRule(ruleCounts, r));
    return matched.length >= 3;
  },

  infer(cluster, ruleCounts) {
    const total = Object.values(ruleCounts).reduce((a, b) => a + b, 0);
    return {
      rationale:
        `Multiple complexity signals are concentrated here (${total} finding(s) across ` +
        `${cluster.ruleIds.length} rule types). ` +
        `This indicates an area that has accumulated complexity over time and ` +
        `needs a systematic refactoring pass, not just point fixes.`,
      steps: [
        'Apply early-return patterns to flatten nested conditionals',
        'Extract deeply nested logic into well-named helper functions',
        'Introduce parameter objects or builder patterns to reduce parameter counts',
        'Split oversized functions along single-responsibility boundaries',
        'Consider whether this area needs an architectural re-think (e.g. pipeline, state machine)',
        'Add characterization tests before refactoring to prevent regressions',
      ],
      confidence: 0.85,
      impact: 'high',
    };
  },
};

// ---------------------------------------------------------------------------
// Pattern: Early Return + Nesting
//   prefer-early-return + no-deep-nesting
// ---------------------------------------------------------------------------

const earlyReturnNesting: InferencePattern = {
  name: 'early-return-nesting',
  label: 'Flatten via Early Returns',

  matches(_cluster, ruleCounts) {
    return hasAllRules(ruleCounts, ['prefer-early-return', 'no-deep-nesting']);
  },

  infer(_cluster, ruleCounts) {
    const nestCount = ruleCounts['no-deep-nesting'] ?? 0;
    return {
      rationale:
        `Deep nesting (${nestCount} finding(s)) co-occurs with opportunities for early returns. ` +
        `Inverting guard conditions and returning early is a low-risk refactoring that ` +
        `will significantly improve readability.`,
      steps: [
        'Identify the deepest nested conditions in each function',
        'Invert the condition and return/continue early for the error/edge case',
        'Repeat until the happy path is at a low indentation level',
        'Run existing tests after each transformation to catch regressions',
      ],
      confidence: 0.9,
      impact: 'medium',
    };
  },
};

// ---------------------------------------------------------------------------
// Fallback pattern: Generic cluster (always matches)
// ---------------------------------------------------------------------------

const genericCluster: InferencePattern = {
  name: 'generic-cluster',
  label: 'General Code Health',

  matches() {
    return true;
  },

  infer(cluster, ruleCounts) {
    const total = Object.values(ruleCounts).reduce((a, b) => a + b, 0);
    const ruleList = cluster.ruleIds.join(', ');
    return {
      rationale:
        `${total} code-health finding(s) detected across rule(s): ${ruleList}. ` +
        `Addressing these will improve maintainability and reduce technical debt.`,
      steps: [
        'Review each finding and understand the underlying issue',
        'Prioritise fixes that affect public API or hot code paths',
        'Apply auto-fixes where available',
        'Add tests to cover the refactored code',
      ],
      confidence: 0.5,
    };
  },
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * All built-in inference patterns, ordered from most specific to least.
 * The first matching pattern wins, with the generic fallback at the end.
 */
export function builtInPatterns(): InferencePattern[] {
  return [
    accumulatedComplexity,   // 3+ complexity rules → strongest signal
    complexityEntanglement,  // large-functions + mixed-abstraction
    flagDrivenBranching,     // boolean-trap + nesting/size
    earlyReturnNesting,      // early-return + deep-nesting
    godModuleDecomposition,  // god-module
    switchPolymorphism,      // switch-wants-polymorphism
    inconsistentErrors,      // inconsistent-error-handling
    genericCluster,          // fallback (always matches)
  ];
}

/**
 * Run inference on a cluster, returning the best match.
 * Always returns a result (generic fallback guarantees it).
 */
export function inferRootCause(
  cluster: FindingCluster,
  patterns?: InferencePattern[],
): { pattern: InferencePattern; result: InferenceResult } {
  const pats = patterns ?? builtInPatterns();
  const ruleCounts = buildRuleCounts(cluster);

  for (const pattern of pats) {
    if (pattern.matches(cluster, ruleCounts)) {
      return { pattern, result: pattern.infer(cluster, ruleCounts) };
    }
  }

  // Should never happen if generic pattern is present, but handle defensively
  const fallback = genericCluster;
  return { pattern: fallback, result: fallback.infer(cluster, ruleCounts) };
}

/**
 * Build a ruleId → count lookup for a cluster.
 */
function buildRuleCounts(cluster: FindingCluster): Record<string, number> {
  const counts: Record<string, number> = {};
  // Use the findingIds length distributed across ruleIds as an approximation.
  // For a precise count we would need the original entries — but ruleIds list
  // plus findingIds count is enough for the patterns.
  // We distribute evenly; patterns mostly use presence checks anyway.
  for (const ruleId of cluster.ruleIds) {
    counts[ruleId] = 0;
  }
  // Each findingId is counted once. Without the original entries, we estimate
  // using even distribution. This is enhanced in the planner via metadata.
  const perRule = Math.max(1, Math.floor(cluster.findingIds.length / cluster.ruleIds.length));
  for (const ruleId of cluster.ruleIds) {
    counts[ruleId] = perRule;
  }
  return counts;
}

/**
 * Build precise rule counts from finding entries.
 * Used by the planner which has access to the original entries.
 */
export function buildPreciseRuleCounts(
  cluster: FindingCluster,
  entries: Map<string, { ruleId: string }>,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const fid of cluster.findingIds) {
    const entry = entries.get(fid);
    if (entry) {
      counts[entry.ruleId] = (counts[entry.ruleId] ?? 0) + 1;
    }
  }
  return counts;
}
