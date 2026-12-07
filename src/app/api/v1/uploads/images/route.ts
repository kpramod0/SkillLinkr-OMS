import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { verifyKeycloakUser, checkGrant, signStorageUrl } from '@/lib/keycloak-pg';

export const dynamic = 'force-dynamic';

const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const auth = await verifyKeycloakUser(request, 'skilllinkr-oms');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const orgId = body.org_id || '';
  const grant = await checkGrant(auth.user.id, 'oms', orgId, request);
  if (!grant.ok) return NextResponse.json({ error: grant.error }, { status: grant.status });

  const mime = String(body.mimeType || 'image/png');
  const size = Number(body.sizeBytes || 0);
  if (!ALLOWED_MIMES.has(mime)) return NextResponse.json({ error: 'Unsupported MIME type' }, { status: 400 });
  if (size <= 0 || size > MAX_BYTES) return NextResponse.json({ error: 'Invalid file size' }, { status: 400 });

  const safeName = String(body.fileName || 'banner.png').replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectKey = `oms/${orgId}/${crypto.randomUUID()}_${safeName}`;
  const signedUrl = signStorageUrl('GET', objectKey, 60);
  return NextResponse.json({ ok: true, objectKey, signedUrl, expiresIn: 60 }, { status: 201 });
}
