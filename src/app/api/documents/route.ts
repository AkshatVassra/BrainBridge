import { NextResponse } from 'next/server';
import { getDocuments } from '@/lib/data';

export async function GET() {
  return NextResponse.json(getDocuments());
}
