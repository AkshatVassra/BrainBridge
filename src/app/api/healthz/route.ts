import { NextResponse } from 'next/server';
import { checkDbConnection } from '@/lib/db';

export async function GET() {
  const dbConnected = await checkDbConnection();
  return NextResponse.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    database: dbConnected ? 'connected' : 'memory_fallback',
  });
}
