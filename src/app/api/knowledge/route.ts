import { NextRequest, NextResponse } from 'next/server';
import { getDbKnowledgeList } from '@/lib/db';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const query = searchParams.get('query') || undefined;
  const status = searchParams.get('status') || undefined;

  const items = await getDbKnowledgeList(query, status);
  return NextResponse.json(items);
}
