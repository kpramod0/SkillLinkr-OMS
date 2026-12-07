import { NextResponse, type NextRequest } from "next/server"

function parseKeycloakCookie(token: string | undefined): { sub?: string; email?: string } | null {
  if (!token || token.length > 8192) return null
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(b64))
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) return null
    if (!payload.sub) return null
    return { sub: payload.sub, email: payload.email }
  } catch {
    return null
  }
}

export async function updateSession(request: NextRequest) {
  const response = NextResponse.next({ request })
  const { pathname } = request.nextUrl

  if (
    pathname === '/' ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/api/v1/public') ||
    pathname.startsWith('/api/v1/auth') ||
    pathname.startsWith('/api/health') ||
    pathname.startsWith('/api/docs')
  ) {
    return response
  }

  const authHdr = request.headers.get('authorization') || ''
  const bearerTok = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : undefined
  const kcUser = parseKeycloakCookie(bearerTok || request.cookies.get('p473_kc_token')?.value)
  if (!kcUser) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  return response
}
