import { NextResponse } from 'next/server';
import { db } from '@/lib/store';
import { INTERVIEW_PROVIDER } from '@/lib/interview-engine';

export async function GET() {
  const store = db();
  return NextResponse.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    database: 'file-store',
    providers: { interview: INTERVIEW_PROVIDER, retrieval: 'bb-retrieval v1 (lexical, permission-aware)' },
    counts: { orgs: store.orgs.length, knowledge: store.knowledge.length },
  });
}
