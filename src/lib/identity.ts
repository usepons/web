const SENDER_ID_KEY = 'pons:senderId';
const SENDER_NAME_KEY = 'pons:senderName';

/**
 * Generate a UUID v4 using crypto.randomUUID (available in modern browsers).
 * Fallback to a manual implementation for older environments.
 */
function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback UUID v4 generation
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Get or create a persistent sender ID for this browser.
 * Stored in localStorage so it persists across sessions.
 */
export function getSenderId(): string {
  try {
    const existing = localStorage.getItem(SENDER_ID_KEY);
    if (existing) return existing;

    const id = generateUUID();
    localStorage.setItem(SENDER_ID_KEY, id);
    return id;
  } catch {
    // localStorage might not be available (private browsing, etc.)
    return generateUUID();
  }
}

/**
 * Get the user's chosen display name, defaulting to 'Operator'.
 */
export function getSenderName(): string {
  try {
    return localStorage.getItem(SENDER_NAME_KEY) || 'Operator';
  } catch {
    return 'Operator';
  }
}

/**
 * Set the user's display name.
 */
export function setSenderName(name: string): void {
  try {
    localStorage.setItem(SENDER_NAME_KEY, name);
  } catch {
    // Silently fail if localStorage is unavailable
  }
}
