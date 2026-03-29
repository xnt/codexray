/**
 * Sample file with patterns that could use early returns
 */

export function processOrder(order: unknown): string {
  if (!order) {
    return 'invalid';
  }
  
  const o = order as Record<string, unknown>;
  
  // This nested if-else could use early return
  if (o.status === 'pending') {
    return 'waiting';
  } else {
    if (o.status === 'processing') {
      return 'in-progress';
    } else {
      if (o.status === 'completed') {
        return 'done';
      } else {
        return 'unknown';
      }
    }
  }
}

// Better version with early returns
export function processOrderBetter(order: unknown): string {
  if (!order) {
    return 'invalid';
  }
  
  const o = order as Record<string, unknown>;
  
  if (o.status === 'pending') {
    return 'waiting';
  }
  
  if (o.status === 'processing') {
    return 'in-progress';
  }
  
  if (o.status === 'completed') {
    return 'done';
  }
  
  return 'unknown';
}

// Pattern that can be auto-fixed
export function checkValue(value: number | undefined): string {
  if (value !== undefined) {
    return 'defined';
  } else {
    return 'undefined';
  }
}

// Another fixable pattern
export function getStatus(isActive: boolean, isVerified: boolean): string {
  if (isActive === true) {
    if (isVerified === true) {
      return 'active-verified';
    } else {
      return 'active-unverified';
    }
  } else {
    return 'inactive';
  }
}
