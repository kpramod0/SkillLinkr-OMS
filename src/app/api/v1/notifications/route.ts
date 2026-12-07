import { NextRequest, NextResponse } from 'next/server';
import { adminPool, verifyKeycloakUser } from '@/lib/keycloak-pg';

export async function GET(req: NextRequest) {
  const auth = await verifyKeycloakUser(req, 'skilllinkr-main');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const r = await adminPool.query(
    `SELECT id, user_id AS recipient_id, title, is_read, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [auth.user.id]
  );
  return NextResponse.json({
    notifications: r.rows.map((row: any) => ({ ...row, read_at: row.is_read ? row.created_at : null })),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await verifyKeycloakUser(req, 'skilllinkr-main');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await req.json().catch(() => ({}));
  if (body.id) {
    await adminPool.query(`UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2`, [body.id, auth.user.id]);
  } else if (body.markAll) {
    await adminPool.query(`UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false`, [auth.user.id]);
  }
  return NextResponse.json({ ok: true });
}
