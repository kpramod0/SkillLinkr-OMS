import { NextResponse } from 'next/server';
import { verifyKeycloakUser, checkGrant, bouncerPool, withOrgTx } from '@/lib/keycloak-pg';

export async function GET() {
  const r = await bouncerPool.query(`SELECT id, org_id, title, created_at FROM opportunities ORDER BY created_at DESC LIMIT 20`);
  return NextResponse.json({ data: r.rows, count: r.rows.length });
}

export async function POST(request: Request) {
  const auth = await verifyKeycloakUser(request, 'skilllinkr-oms');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const orgId = body.org_id || '';
  const grant = await checkGrant(auth.user.id, 'oms', orgId, request);
  if (!grant.ok) return NextResponse.json({ error: grant.error }, { status: grant.status });

  const row = await withOrgTx(auth.user.id, orgId, async (c) => {
    const r = await c.query(
      `INSERT INTO opportunities (org_id, title, created_by) VALUES ($1, $2, $3) RETURNING id, org_id, title`,
      [orgId, body.title || 'SDE Intern', auth.user.id]
    );
    return r.rows[0];
  });
  return NextResponse.json({ ok: true, data: row });
}
