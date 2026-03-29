/**
 * Sample file in a subfolder for testing subfolder scanning
 */

// This function has too many parameters
export function formatUser(
  firstName: string,
  lastName: string,
  email: string,
  phone: string,
  address: string,
  city: string
): string {
  return `${firstName} ${lastName} (${email}, ${phone}) - ${address}, ${city}`;
}

// This function is deeply nested
export function validateInput(input: unknown): boolean {
  if (input) {
    if (typeof input === 'object') {
      if (input !== null) {
        const obj = input as Record<string, unknown>;
        if (obj.value !== undefined) {
          if (typeof obj.value === 'string') {
            if (obj.value.length > 0) {
              return true;
            }
          }
        }
      }
    }
  }
  return false;
}
