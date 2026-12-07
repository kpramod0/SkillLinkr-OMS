import { createServerPgClient as createClient } from '@/lib/pg-db';
import { NextResponse } from 'next/server'
import { resolveOmsIdentity } from '@/lib/role-resolver'

export const dynamic = 'force-dynamic'

function resolveTrustedOrigin(request: Request, requestUrl: URL): { origin: string | null; error: string | null } {
  const trustedHosts = new Set<string>([
    '127.0.0.1:3003',
    'localhost:3003',
    '127.0.0.1:3001',
    'localhost:3001',
    '127.0.0.1:3000',
    'localhost:3000',
  ])
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  if (siteUrl) {
    try { trustedHosts.add(new URL(siteUrl).host.toLowerCase()) } catch {}
  }
  const extra = process.env.ALLOWED_REDIRECT_HOSTS
  if (extra) {
    for (const h of extra.split(',')) {
      const clean = h.trim().toLowerCase()
      if (clean) trustedHosts.add(clean)
    }
  }

  const xfh = request.headers.get('x-forwarded-host')
  const hostHeader = request.headers.get('host')
  const candidate = (xfh !== null ? xfh : hostHeader) || requestUrl.host
  const normalized = candidate.trim().toLowerCase()

  if (!normalized || /[,\\/\s@#?%]/.test(normalized) || !trustedHosts.has(normalized)) {
    return { origin: null, error: 'Untrusted redirect host' }
  }

  const rawProto = (request.headers.get('x-forwarded-proto') || requestUrl.protocol.replace(':', '') || 'http').toLowerCase().trim()
  if (rawProto !== 'http' && rawProto !== 'https') {
    return { origin: null, error: 'Untrusted redirect protocol' }
  }
  const isLocal = normalized.startsWith('127.0.0.1:') || normalized.startsWith('localhost:')
  const proto = !isLocal && process.env.NODE_ENV === 'production' ? 'https' : rawProto
  return { origin: `${proto}://${normalized}`, error: null }
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const { origin, error: hostError } = resolveTrustedOrigin(request, requestUrl)
  if (hostError || !origin) {
    return NextResponse.json({ error: hostError || 'Untrusted host' }, { status: 400 })
  }
  const code = requestUrl.searchParams.get('code')

  const db = await createClient()
  let sessionData: any = null;
  let kcTokenToSet: string | null = null;

  if (code) {
    const KC_BASE = process.env.KEYCLOAK_URL || 'http://127.0.0.1:18080';
    const KC_REALM = process.env.KEYCLOAK_REALM || 'skilllinkr-staging';
    try {
      const tRes = await fetch(`${KC_BASE}/realms/${KC_REALM}/protocol/openid-connect/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: 'skilllinkr-main',
          code,
          redirect_uri: `${origin}/auth/callback`,
        }),
      });
      if (tRes.ok) {
        const tj = await tRes.json();
        const { verifyKeycloakTokenString } = await import('@/lib/keycloak-pg');
        const v = await verifyKeycloakTokenString(tj.access_token || '', 'skilllinkr-main');
        if (v.ok) {
          sessionData = { user: v.user };
          kcTokenToSet = tj.access_token;
        }
      }
    } catch {}
  } else {
    const { data } = await db.auth.getSession()
    sessionData = data?.session
  }

  if (!sessionData?.user?.email) {
    return NextResponse.redirect(new URL('/login?error=unauthorized', origin))
  }

  const email = sessionData.user.email

  try {
    // Determine the user's role and state using the Single Source of Truth
    const identity = await resolveOmsIdentity(email)

    switch (identity.role) {
      case 'super_admin':
      case 'admin':
        if (!identity.onboardingCompleted) {
          return NextResponse.redirect(new URL('/admin/onboarding', origin))
        }
        return NextResponse.redirect(new URL('/admin/dashboard', origin))

      case 'ambassador':
        if (!identity.onboardingCompleted) {
          // Pass the invitationId in the query string or session, we'll fetch it on the page
          return NextResponse.redirect(new URL('/ambassador/onboarding', origin))
        }
        return NextResponse.redirect(new URL('/ambassador/dashboard', origin))

      case 'society':
      case 'society_candidate':
        if (!identity.onboardingCompleted) {
          return NextResponse.redirect(new URL('/society/onboarding', origin))
        }
        return NextResponse.redirect(new URL('/society/dashboard', origin))

      case 'denied':
      default:
        // Clear session and redirect to signup with error
        await db.auth.signOut()
        return NextResponse.redirect(new URL('/signup?error=denied', origin))
    }
  } catch (error) {
    console.error('Error in auth callback:', error)
    await db.auth.signOut()
    return NextResponse.redirect(new URL('/login?error=server_error', origin))
  }
}
