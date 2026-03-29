/**
 * Sample file with deep nesting for testing no-deep-nesting rule
 */

export function processUser(user: unknown): string {
  // This function has deep nesting
  if (user && typeof user === 'object') {
    const u = user as Record<string, unknown>;
    if (u.profile) {
      const profile = u.profile as Record<string, unknown>;
      if (profile.settings) {
        const settings = profile.settings as Record<string, unknown>;
        if (settings.notifications) {
          const notifications = settings.notifications as Record<string, unknown>;
          if (notifications.email) {
            if (notifications.email === true) {
              return 'email-enabled';
            } else {
              return 'email-disabled';
            }
          }
        }
      }
    }
  }
  return 'unknown';
}

// Better approach with early returns
export function processUserBetter(user: unknown): string {
  if (!user || typeof user !== 'object') {
    return 'unknown';
  }
  
  const u = user as Record<string, unknown>;
  if (!u.profile) {
    return 'unknown';
  }
  
  const profile = u.profile as Record<string, unknown>;
  if (!profile.settings) {
    return 'unknown';
  }
  
  const settings = profile.settings as Record<string, unknown>;
  if (!settings.notifications) {
    return 'unknown';
  }
  
  const notifications = settings.notifications as Record<string, unknown>;
  return notifications.email === true ? 'email-enabled' : 'email-disabled';
}

// Another deeply nested function
export function validateData(data: unknown): boolean {
  if (data) {
    if (typeof data === 'object') {
      const d = data as Record<string, unknown>;
      if (d.items) {
        if (Array.isArray(d.items)) {
          for (const item of d.items) {
            if (item) {
              if (typeof item === 'object') {
                const i = item as Record<string, unknown>;
                if (i.value) {
                  if (typeof i.value === 'number') {
                    if (i.value > 0) {
                      // Valid item
                    } else {
                      return false;
                    }
                  }
                }
              }
            }
          }
          return true;
        }
      }
    }
  }
  return false;
}
