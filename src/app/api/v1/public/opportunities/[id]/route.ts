import { NextResponse } from 'next/server';
import { verifyKeycloakUser, checkGrant, bouncerPool, withOrgTx } from '@/lib/keycloak-pg';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await bouncerPool.query(`SELECT id, org_id, title, created_at FROM opportunities WHERE id = $1`, [id]);
  if (!r.rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ data: r.rows[0] });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await verifyKeycloakUser(request, 'skilllinkr-oms');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const existing = await bouncerPool.query(`SELECT org_id FROM opportunities WHERE id = $1`, [id]);
  if (!existing.rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const orgId = existing.rows[0].org_id;
  const grant = await checkGrant(auth.user.id, 'oms', orgId, request);
  if (!grant.ok) return NextResponse.json({ error: grant.error }, { status: grant.status });

  const body = await request.json();
  const row = await withOrgTx(auth.user.id, orgId, async (c) => {
    const r = await c.query(`UPDATE opportunities SET title = COALESCE($2, title) WHERE id = $1 RETURNING *`, [id, body.title || null]);
    return r.rows[0];
  });
  return NextResponse.json({ ok: true, data: row });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await verifyKeycloakUser(request, 'skilllinkr-oms');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const existing = await bouncerPool.query(`SELECT org_id FROM opportunities WHERE id = $1`, [id]);
  if (!existing.rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const orgId = existing.rows[0].org_id;
  const grant = await checkGrant(auth.user.id, 'oms', orgId, request);
  if (!grant.ok) return NextResponse.json({ error: grant.error }, { status: grant.status });

  await withOrgTx(auth.user.id, orgId, async (c) => {
    await c.query(`DELETE FROM opportunities WHERE id = $1`, [id]);
  });
  return NextResponse.json({ ok: true, deletedId: id });
}
