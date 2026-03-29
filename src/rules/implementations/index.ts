/**
 * Rule implementations index
 * 
 * Exports all built-in rules.
 */

export { noLargeFunctionsRule, DEFAULT_MAX_LINES } from './no-large-functions.js';
export { maxParamsRule, DEFAULT_MAX_PARAMS } from './max-params.js';
export { noDeepNestingRule, DEFAULT_MAX_DEPTH } from './no-deep-nesting.js';
export { preferEarlyReturnRule, isAutoFixable } from './prefer-early-return.js';
export { booleanParameterTrapRule } from './boolean-parameter-trap.js';
export { mixedAbstractionLevelsRule } from './mixed-abstraction-levels.js';
export { inconsistentErrorHandlingRule } from './inconsistent-error-handling.js';
export { switchWantsPolymorphismRule } from './switch-wants-polymorphism.js';
export { godModuleRule } from './god-module.js';

import { noLargeFunctionsRule } from './no-large-functions.js';
import { maxParamsRule } from './max-params.js';
import { noDeepNestingRule } from './no-deep-nesting.js';
import { preferEarlyReturnRule } from './prefer-early-return.js';
import { booleanParameterTrapRule } from './boolean-parameter-trap.js';
import { mixedAbstractionLevelsRule } from './mixed-abstraction-levels.js';
import { inconsistentErrorHandlingRule } from './inconsistent-error-handling.js';
import { switchWantsPolymorphismRule } from './switch-wants-polymorphism.js';
import { godModuleRule } from './god-module.js';
import type { Rule } from '../types.js';

/**
 * All built-in rules
 */
export const builtInRules: Rule[] = [
  noLargeFunctionsRule,
  maxParamsRule,
  noDeepNestingRule,
  preferEarlyReturnRule,
  booleanParameterTrapRule,
  mixedAbstractionLevelsRule,
  inconsistentErrorHandlingRule,
  switchWantsPolymorphismRule,
  godModuleRule
];

