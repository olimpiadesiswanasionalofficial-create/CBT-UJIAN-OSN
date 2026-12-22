export function isVercelServerlessEnv(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(
    String(env['VERCEL'] || '').trim() ||
      String(env['VERCEL_ENV'] || '').trim() ||
      String(env['AWS_LAMBDA_FUNCTION_NAME'] || '').trim()
  );
}

/**
 * Restores the original `/api/...` URL when Vercel rewrites `/api/(.*)` to
 * `/api/index?__api_path=$1`, while preserving query parameters and rejecting
 * path-traversal segments.
 */
export function normalizeVercelApiUrl(rawUrl: string | undefined): string {
  const input = String(rawUrl || '/').trim() || '/';
  let parsed: URL;
  try {
    parsed = new URL(input, 'http://localhost');
  } catch {
    return input.startsWith('/') ? input : `/${input}`;
  }

  const pathname = parsed.pathname.replace(/\/{2,}/g, '/');
  const isIndexEntry = pathname === '/api/index' || pathname === '/api/index.mjs';

  if (isIndexEntry && parsed.searchParams.has('__api_path')) {
    const rawSubPath = parsed.searchParams.get('__api_path') || '';
    parsed.searchParams.delete('__api_path');

    const safeSegments = rawSubPath
      .replace(/\\/g, '/')
      .split('/')
      .filter((seg) => seg !== '' && seg !== '.' && seg !== '..');

    const restoredPath = safeSegments.length > 0 ? `/api/${safeSegments.join('/')}` : '/api';
    const remainingQuery = parsed.searchParams.toString();
    return remainingQuery ? `${restoredPath}?${remainingQuery}` : restoredPath;
  }

  if (pathname === '/api/index' || pathname === '/api/index.mjs') {
    const remainingQuery = parsed.searchParams.toString();
    return remainingQuery ? `/api?${remainingQuery}` : '/api';
  }

  const query = parsed.searchParams.toString();
  return query ? `${pathname}?${query}` : pathname;
}
