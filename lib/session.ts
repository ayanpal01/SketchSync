const SESSION_CODE_KEY = 'whiteboard_session_code';
const SESSION_ROLE_KEY = 'whiteboard_session_role';

export type SessionRole = 'display' | 'input';

export function saveSession(code: string, role: SessionRole): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(SESSION_CODE_KEY, code);
  sessionStorage.setItem(SESSION_ROLE_KEY, role);
}

export function getStoredSession(): { code: string; role: SessionRole } | null {
  if (typeof window === 'undefined') return null;
  const code = sessionStorage.getItem(SESSION_CODE_KEY);
  const role = sessionStorage.getItem(SESSION_ROLE_KEY) as SessionRole | null;
  if (code && role) {
    return { code, role };
  }
  return null;
}

export function clearStoredSession(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(SESSION_CODE_KEY);
  sessionStorage.removeItem(SESSION_ROLE_KEY);
}

export function formatSessionCode(code: string): string {
  // Format as XXX-XXX for readability
  const upper = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (upper.length <= 3) return upper;
  return `${upper.slice(0, 3)}-${upper.slice(3, 6)}`;
}

export function normalizeSessionCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
