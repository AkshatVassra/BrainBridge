import { NextResponse } from 'next/server';
import { getRisks } from '@/lib/data';

export async function GET() {
  return NextResponse.json(getRisks());
}
