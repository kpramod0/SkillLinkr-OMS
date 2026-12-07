import { NextResponse } from 'next/server';
import { bouncerPool } from '@/lib/keycloak-pg';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const opportunityId = String(body.opportunityId || body.opportunity_id || '').trim();
  if (!opportunityId) return NextResponse.json({ error: 'Missing opportunityId' }, { status: 400 });
  const r = await bouncerPool.query(`SELECT id FROM opportunities WHERE id::text = $1 LIMIT 1`, [opportunityId]);
  if (!r.rows.length) return NextResponse.json({ error: 'Opportunity not found' }, { status: 404 });
  return NextResponse.json({ ok: true, opportunityId });
}
