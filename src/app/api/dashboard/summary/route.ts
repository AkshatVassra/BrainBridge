import { NextResponse } from 'next/server';
import { getDbDashboardSummary } from '@/lib/db';

export async function GET() {
  const summary = await getDbDashboardSummary();
  return NextResponse.json(summary);
}
