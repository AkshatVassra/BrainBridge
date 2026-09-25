import { NextResponse } from 'next/server';
import { getDbDocuments } from '@/lib/db';

export async function GET() {
  const documents = await getDbDocuments();
  return NextResponse.json(documents);
}
