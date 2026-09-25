import { NextRequest, NextResponse } from 'next/server';
import { getDbKnowledgeById } from '@/lib/db';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const item = await getDbKnowledgeById(id);
  if (!item) {
    return NextResponse.json({ error: 'Knowledge item not found' }, { status: 404 });
  }
  return NextResponse.json(item);
}
