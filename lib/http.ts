/**
 * Same-origin guard for state-changing API routes.
 *
 * Browsers send `Origin` on cross-origin POSTs and on many same-origin POSTs.
 * Non-browser clients may omit it; those are still rate-limited, and every
 * mutation requires a wallet signature the caller must already hold.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  if (origin === "null") return false;

  const host = request.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }

  if (host && originHost === host) return true;

  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) {
    try {
      if (new URL(configured).host === originHost) return true;
    } catch {
      // A malformed NEXT_PUBLIC_APP_URL must not open the API up.
    }
  }

  return false;
}
