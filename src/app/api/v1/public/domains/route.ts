import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const DOMAINS = [
  { slug: 'ai-ml', name: 'AI / ML' },
  { slug: 'web-development', name: 'Web Development' },
  { slug: 'systems', name: 'Systems & Cloud' },
  { slug: 'cybersecurity', name: 'Cybersecurity' },
];

export async function GET() {
  return NextResponse.json({ data: DOMAINS });
}
