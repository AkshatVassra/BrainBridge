import { NextResponse } from 'next/server';
import { getDbRisks } from '@/lib/db';

export async function GET() {
  const risks = await getDbRisks();
  return NextResponse.json(risks);
}
