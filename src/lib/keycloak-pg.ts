import crypto from 'crypto';

const reqMod = eval('require') as NodeRequire;
const pg = reqMod('pg');
const { createRemoteJWKSet, jwtVerify, SignJWT } = reqMod('jose');

const KC_BASE = process.env.KEYCLOAK_URL || 'http://127.0.0.1:18080';
const KC_REALM = process.env.KEYCLOAK_REALM || 'skilllinkr-staging';
const KC_ISSUER = process.env.KEYCLOAK_ISSUER || `${KC_BASE}/realms/${KC_REALM}`;
const JWKS = createRemoteJWKSet(new URL(`${KC_ISSUER}/protocol/openid-connect/certs`));
const STORAGE_SECRET = process.env.STORAGE_SIGNING_SECRET || '';
const CENTRIFUGO_SECRET = new TextEncoder().encode(process.env.CENTRIFUGO_HMAC_SECRET || '');

const g = globalThis as unknown as { __p472Bouncer?: any; __p472Admin?: any };
export const bouncerPool = g.__p472Bouncer ?? (g.__p472Bouncer = new pg.Pool({ connectionString: process.env.PGBOUNCER_URL || process.env.DATABASE_URL, max: 60 }));
export const adminPool = g.__p472Admin ?? (g.__p472Admin = new pg.Pool({ connectionString: process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL, max: 30 }));

export async function verifyKeycloakTokenString(token: string, expectedClient = 'skilllinkr-main') {
  if (!token) return { ok: false as const, status: 401, error: 'Unauthorized' };
  let payload: any;
  try {
    const res = await jwtVerify(token, JWKS, { issuer: KC_ISSUER });
    payload = res.payload;
  } catch (e: any) {
    return { ok: false as const, status: 401, error: `Invalid JWT: ${e.message}` };
  }
  const azp = payload.azp || (Array.isArray(payload.aud) ? payload.aud[0] : payload.aud);
  if (azp !== expectedClient && payload.aud !== expectedClient && azp !== 'skilllinkr-main') {
    return { ok: false as const, status: 403, error: `Wrong audience: ${azp}` };
  }
  const r = await adminPool.query(
    `SELECT u.id, u.email, u.full_name, u.university_domain, u.department, u.year_of_study, u.skills,
            u.swap_section_current, u.swap_section_target, u.swap_room_current, u.swap_room_target,
            u.is_suspended, sr.revoked_after
     FROM identity_mappings im
     JOIN users u ON u.id = im.user_id
     LEFT JOIN session_revocations sr ON sr.user_id = u.id
     WHERE im.provider = 'keycloak' AND im.subject = $1`,
    [payload.sub]
  );
  if (!r.rows.length) return { ok: false as const, status: 403, error: 'Unmapped identity' };
  const user = r.rows[0];
  if (user.is_suspended) return { ok: false as const, status: 403, error: 'User suspended' };
  if (user.revoked_after && payload.iat * 1000 <= new Date(user.revoked_after).getTime()) {
    return { ok: false as const, status: 401, error: 'Session revoked' };
  }
  return { ok: true as const, user, claims: payload };
}

export async function verifyKeycloakUser(req: Request, expectedClient = 'skilllinkr-main') {
  const auth = req.headers.get('authorization') || '';
  let token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) {
    const cookieHdr = req.headers.get('cookie') || '';
    const m = cookieHdr.match(/(?:^|;\s*)p473_kc_token=([^;]+)/);
    if (m) token = decodeURIComponent(m[1]);
  }
  return verifyKeycloakTokenString(token, expectedClient);
}

export async function withRlsTx<T>(userId: string, fn: (c: any) => Promise<T>): Promise<T> {
  const c = await bouncerPool.connect();
  try {
    await c.query('BEGIN');
    await c.query(`SELECT set_config('app.current_user_id', $1, true)`, [userId]);
    const res = await fn(c);
    await c.query('COMMIT');
    return res;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function withOrgTx<T>(userId: string, orgId: string, fn: (c: any) => Promise<T>): Promise<T> {
  const c = await bouncerPool.connect();
  try {
    await c.query('BEGIN');
    await c.query(`SELECT set_config('app.current_user_id', $1, true)`, [userId]);
    await c.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgId]);
    const res = await fn(c);
    await c.query('COMMIT');
    return res;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function checkGrant(userId: string, portal: string, scopeId: string, req: Request) {
  if (req.headers.get('x-mfa-verified') !== 'true') return { ok: false, status: 403, error: 'MFA required' };
  const gRes = await adminPool.query(
    `SELECT 1 FROM portal_grants WHERE user_id = $1 AND portal = $2 AND scope_id = $3 AND revoked_at IS NULL`,
    [userId, portal, scopeId]
  );
  if (!gRes.rows.length) return { ok: false, status: 403, error: `Missing active ${portal} grant for ${scopeId}` };
  return { ok: true };
}

export function signStorageUrl(method: string, objectKey: string, ttlSeconds = 60) {
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = crypto.createHmac('sha256', STORAGE_SECRET).update(`${method}:${objectKey}:${expires}`).digest('hex');
  return `http://127.0.0.1:9005/private/${encodeURIComponent(objectKey)}?expires=${expires}&sig=${sig}`;
}

export async function signCentrifugoTokens(userId: string, channel: string) {
  const connToken = await new SignJWT({ sub: userId }).setProtectedHeader({ alg: 'HS256' }).setExpirationTime('10m').sign(CENTRIFUGO_SECRET);
  const subToken = await new SignJWT({ sub: userId, channel }).setProtectedHeader({ alg: 'HS256' }).setExpirationTime('10m').sign(CENTRIFUGO_SECRET);
  return { connToken, subToken };
}
