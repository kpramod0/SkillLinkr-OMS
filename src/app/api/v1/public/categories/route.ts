import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const CATEGORIES = [
  { slug: 'hackathon', name: 'Hackathon' },
  { slug: 'internship', name: 'Internship' },
  { slug: 'research', name: 'Research' },
  { slug: 'competition', name: 'Competition' },
];

export async function GET() {
  return NextResponse.json({ data: CATEGORIES });
}
