import { NextRequest, NextResponse } from 'next/server';
import { getKnowledgeList } from '@/lib/data';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const query = searchParams.get('query') || undefined;
  const status = searchParams.get('status') || undefined;

  const items = getKnowledgeList(query, status);
  return NextResponse.json(items);
}
