/**
 * JSON reporter for RefactorPlan output.
 *
 * Serialises the plan as structured JSON suitable for
 * machine consumption or piping into other tools.
 */

import type { RefactorPlan } from '../planner/types.js';

export interface PlanJsonOptions {
  /** Pretty print with indentation (default: true) */
  pretty?: boolean;
}

/**
 * Format a RefactorPlan as a JSON string.
 */
export function formatPlanJson(
  plan: RefactorPlan,
  options: PlanJsonOptions = {},
): string {
  const { pretty = true } = options;

  const output = {
    version: '1.0.0',
    attribution:
      'made with Grok & Codexray [https://github.com/xnt/codexray] by Vicente Plata [https://x.com/xnt]',
    ...plan,
  };

  return JSON.stringify(output, null, pretty ? 2 : 0);
}

/**
 * Write plan JSON to a file.
 */
export function writePlanJsonToFile(
  plan: RefactorPlan,
  filePath: string,
  options: PlanJsonOptions = {},
): void {
  const fs = require('fs');
  const content = formatPlanJson(plan, options);
  fs.writeFileSync(filePath, content, 'utf-8');
}
