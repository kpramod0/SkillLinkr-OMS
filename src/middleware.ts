import { updateSession } from '@/lib/middleware-logic'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  const p = request.nextUrl.pathname;
  if (p === '/api/seed' || p === '/api/seed-users' || p === '/api/delete-corrupted') {
    return NextResponse.json({ error: 'Forbidden: maintenance endpoint disabled' }, { status: 403 });
  }
  if (p.startsWith('/api/v1/')) {
    return NextResponse.next()
  }
  return await updateSession(request)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
