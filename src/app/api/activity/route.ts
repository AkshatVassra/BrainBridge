import { NextResponse } from 'next/server';
import { getDbActivity } from '@/lib/db';

export async function GET() {
  const activity = await getDbActivity();
  return NextResponse.json(activity);
}
