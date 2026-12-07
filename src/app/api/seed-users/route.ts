import { NextResponse } from 'next/server';
const deny = () => NextResponse.json({ error: 'Forbidden: dev seed-users route disabled' }, { status: 403 });
export const GET = deny;
export const POST = deny;
export const PUT = deny;
export const PATCH = deny;
export const DELETE = deny;
