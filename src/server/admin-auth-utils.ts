import crypto from 'node:crypto';
import type { Request } from 'express';

export const ADMIN_SESSION_COOKIE_NAME = 'cbt_admin_session';
export const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export interface AdminSessionPayload {
  sub: string;
  role: 'admin';
  iat: number;
  exp: number;
  jti: string;
}

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

export function getAdminCredentials(): { username: string; password: string } {
  const username = (process.env['ADMIN_USERNAME'] || 'adminpusat').trim();
  const password = process.env['ADMIN_PASSWORD'] || 'Nauracantik27';
  return { username, password };
}

export function getAdminSessionSecret(): string {
  const envSecret = process.env['ADMIN_SESSION_SECRET'] || process.env['SESSION_SECRET'] || '';
  return envSecret.trim() || EPHEMERAL_FALLBACK_SECRET;
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = sha256Buffer(String(a ?? ''));
  const bufB = sha256Buffer(String(b ?? ''));
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  const expected = getAdminCredentials();
  const userMatch = safeEqualStrings(String(username ?? '').trim(), expected.username);
  const passMatch = safeEqualStrings(String(password ?? ''), expected.password);
  return userMatch && passMatch;
}

export function signAdminSessionToken(
  username: string,
  options?: { nowMs?: number; ttlMs?: number; secret?: string }
): { token: string; payload: AdminSessionPayload } {
  const nowMs = options?.nowMs ?? Date.now();
  const ttlMs = options?.ttlMs ?? ADMIN_SESSION_TTL_MS;
  const secret = options?.secret || getAdminSessionSecret();

  const payload: AdminSessionPayload = {
    sub: String(username || '').trim() || getAdminCredentials().username,
    role: 'admin',
    iat: nowMs,
    exp: nowMs + ttlMs,
    jti: crypto.randomBytes(12).toString('hex'),
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload, 'utf8')
    .digest('base64url');

  return {
    token: `${encodedPayload}.${signature}`,
    payload,
  };
}

export function verifyAdminSessionToken(
  token: string | null | undefined,
  options?: { nowMs?: number; secret?: string }
): AdminSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const secret = options?.secret || getAdminSessionSecret();
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload, 'utf8')
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<AdminSessionPayload>;

    if (!decoded || decoded.role !== 'admin' || typeof decoded.sub !== 'string' || !decoded.sub) {
      return null;
    }
    if (typeof decoded.exp !== 'number' || !Number.isFinite(decoded.exp)) {
      return null;
    }
    const nowMs = options?.nowMs ?? Date.now();
    if (decoded.exp <= nowMs) {
      return null;
    }

    return decoded as AdminSessionPayload;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    const rawVal = pair.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function extractAdminTokenFromRequest(req: Pick<Request, 'headers'>): {
  token: string;
  source: 'bearer' | 'header' | 'cookie' | 'none';
} {
  const authHeader = String(req.headers['authorization'] || '');
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) {
      return { token: bearerToken, source: 'bearer' };
    }
  }

  const xAdminToken = String(req.headers['x-admin-token'] || '').trim();
  if (xAdminToken) {
    return { token: xAdminToken, source: 'header' };
  }

  const cookies = parseCookies(
    typeof req.headers['cookie'] === 'string' ? req.headers['cookie'] : ''
  );
  const cookieToken = String(cookies[ADMIN_SESSION_COOKIE_NAME] || '').trim();
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }

  return { token: '', source: 'none' };
}

export function isSecureProxyRequest(req: Pick<Request, 'headers' | 'secure'>): boolean {
  if (req.secure) return true;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return forwardedProto === 'https';
}

export function buildAdminSessionCookie(
  token: string,
  options: { secure: boolean; maxAgeSeconds?: number }
): string {
  const maxAge = Math.max(0, Math.floor(options.maxAgeSeconds ?? ADMIN_SESSION_TTL_MS / 1000));
  const parts = [
    `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
  ];
  if (options.secure) {
    parts.push('SameSite=None', 'Partitioned', 'Secure');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function clearAdminSessionCookie(options: { secure: boolean }): string {
  const parts = [
    `${ADMIN_SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'HttpOnly',
  ];
  if (options.secure) {
    parts.push('SameSite=None', 'Partitioned', 'Secure');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function extractHostFromUrl(rawUrl: string): string {
  try {
    return new URL(rawUrl).host.toLowerCase();
  } catch {
    return '';
  }
}

export function hasValidAdminCsrf(req: Pick<Request, 'headers' | 'method'>): boolean {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const authHeader = String(req.headers['authorization'] || '');
  if (authHeader.toLowerCase().startsWith('bearer ') && authHeader.slice(7).trim().length > 0) {
    return true;
  }

  if (String(req.headers['x-admin-token'] || '').trim().length > 0) {
    return true;
  }

  const requestedWith = String(req.headers['x-requested-with'] || '').trim().toLowerCase();
  if (requestedWith === 'xmlhttprequest') {
    return true;
  }

  const forwardedHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const hostHeader = String(req.headers['host'] || '').trim().toLowerCase();
  const allowedHosts = new Set([forwardedHost, hostHeader].filter(Boolean));

  const origin = String(req.headers['origin'] || '').trim();
  if (origin) {
    const originHost = extractHostFromUrl(origin);
    return Boolean(originHost && allowedHosts.has(originHost));
  }

  const referer = String(req.headers['referer'] || '').trim();
  if (referer) {
    const refererHost = extractHostFromUrl(referer);
    return Boolean(refererHost && allowedHosts.has(refererHost));
  }

  return false;
}
