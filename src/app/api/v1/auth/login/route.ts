import { NextRequest, NextResponse } from 'next/server';
import { adminPool, verifyKeycloakTokenString } from '@/lib/keycloak-pg';

const KC_BASE = process.env.KEYCLOAK_URL || 'http://127.0.0.1:18080';
const KC_REALM = process.env.KEYCLOAK_REALM || 'skilllinkr-staging';

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }
    const tokenRes = await fetch(`${KC_BASE}/realms/${KC_REALM}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'password',
        client_id: 'skilllinkr-main',
        username: email.toLowerCase().trim(),
        password,
      }),
    });
    if (!tokenRes.ok) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }
    const tokenJson = await tokenRes.json();
    const accessToken = tokenJson.access_token;
    const verified = await verifyKeycloakTokenString(accessToken, 'skilllinkr-main');
    if (!verified.ok) {
      return NextResponse.json({ error: verified.error }, { status: verified.status });
    }
    const uRes = await adminPool.query(
      `SELECT id, email, full_name, is_suspended FROM users WHERE id = $1 LIMIT 1`,
      [verified.user.id]
    );
    const res = NextResponse.json({
      ok: true,
      user: verified.user,
      oppUser: uRes.rows[0] ? { role: 'student', status: uRes.rows[0].is_suspended ? 'suspended' : 'active', onboarding_completed: true } : null,
      access_token: accessToken,
    });
    res.cookies.set('p473_kc_token', accessToken, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 3600 });
    return res;
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Login failed' }, { status: 500 });
  }
}
