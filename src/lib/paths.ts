/** Vite injects `BASE_URL` (always with a trailing slash) for the deploy path. */
const BASE = import.meta.env.BASE_URL || '/';

/** Prefix an app-absolute path with the deployment base (GitHub Pages sub-path). */
export function withBase(path: string): string {
  const clean = path.replace(/^\//, '');
  return `${BASE.replace(/\/$/, '')}/${clean}`;
}

/** Remove the deployment base from a path so comparisons stay base-agnostic. */
export function stripBase(path: string): string {
  const prefix = BASE.replace(/\/$/, '');
  return prefix && path.startsWith(prefix) ? path.slice(prefix.length) || '/' : path;
}
