/**
 * Sample file with large functions for testing no-large-functions rule
 */

// This function is intentionally large to trigger the rule
export function processData(
  data: unknown[],
  options: Record<string, unknown>,
  callback: (result: unknown) => void
): void {
  // Lots of code here to make the function large
  const result: Record<string, unknown> = {};
  
  for (const item of data) {
    if (typeof item === 'object' && item !== null) {
      const keys = Object.keys(item as object);
      for (const key of keys) {
        const value = (item as Record<string, unknown>)[key];
        if (value !== undefined && value !== null) {
          if (Array.isArray(value)) {
            result[key] = value.map(v => {
              if (typeof v === 'string') {
                return v.toUpperCase();
              }
              if (typeof v === 'number') {
                return v * 2;
              }
              return v;
            });
          } else if (typeof value === 'string') {
            result[key] = value.trim().toLowerCase();
          } else if (typeof value === 'number') {
            result[key] = Math.round(value);
          } else {
            result[key] = value;
          }
        }
      }
    }
  }
  
  // More processing
  const finalResult = {
    ...result,
    processedAt: new Date().toISOString(),
    version: '1.0.0'
  };
  
  // Even more code
  if (options.validate) {
    for (const key of Object.keys(finalResult)) {
      if (finalResult[key] === undefined) {
        delete finalResult[key];
      }
    }
  }
  
  // And more
  if (options.transform) {
    const transformed: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(finalResult)) {
      transformed[`transformed_${key}`] = value;
    }
    callback(transformed);
    return;
  }
  
  callback(finalResult);
}

// A smaller, well-structured function
export function calculateSum(numbers: number[]): number {
  return numbers.reduce((sum, n) => sum + n, 0);
}
