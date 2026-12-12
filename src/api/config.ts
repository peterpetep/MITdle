// Static vs server mode (§10). VITE_API_URL unset → static mode: today's app,
// HashRouter + localStorage, no network calls. The Docker build sets it to "/".
const raw: string | undefined = import.meta.env.VITE_API_URL;

export const API_URL: string = raw ? raw.replace(/\/+$/, '') : '';
export const apiEnabled: boolean = raw !== undefined && raw !== '';

/** Absolute-or-root-relative URL for an API path like `/api/home`. */
export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}
