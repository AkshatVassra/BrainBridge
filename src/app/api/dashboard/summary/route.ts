import { NextResponse } from 'next/server';
import { getDashboardSummary } from '@/lib/data';

export async function GET() {
  const summary = getDashboardSummary();
  return NextResponse.json(summary);
}
