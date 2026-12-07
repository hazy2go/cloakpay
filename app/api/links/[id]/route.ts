import { NextResponse } from 'next/server';
import { getLink } from '@/lib/storage';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const link = await getLink(id);
  if (!link) return NextResponse.json({ error: 'not found' }, { status: 404 });
  // Conservative cache: short, private. IDs are unguessable, so a short public CDN cache
  // would also be safe, but private is the safe default in case proxies misinterpret it.
  return NextResponse.json(link, {
    headers: { 'Cache-Control': 'private, max-age=10' },
  });
}
