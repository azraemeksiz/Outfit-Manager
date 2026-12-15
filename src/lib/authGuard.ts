/**
 * Who may see which page. The data itself is protected by row level security in the database; this only keeps a
 * signed-out visitor from landing on empty app pages and sends them to the login page instead.
 */
export const PUBLIC_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password'];

export function needsLogin(pathname: string, signedIn: boolean): boolean {
  if (signedIn) return false;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return !PUBLIC_ROUTES.includes(path);
}
