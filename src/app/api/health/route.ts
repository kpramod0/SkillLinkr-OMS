import { NextResponse } from 'next/server';
import { bouncerPool } from '@/lib/keycloak-pg';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await bouncerPool.query('SELECT 1');
    return NextResponse.json({ ok: true, db: 'postgresql' }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 503 });
  }
}
