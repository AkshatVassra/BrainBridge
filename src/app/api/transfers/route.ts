import { NextRequest, NextResponse } from 'next/server';
import { addDbTransfer, getDbTransfers } from '@/lib/db';

export async function GET() {
  const transfers = await getDbTransfers();
  return NextResponse.json(transfers);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    if (!body.title || !body.successor) {
      return NextResponse.json({ error: 'Title and successor are required' }, { status: 400 });
    }
    const transfer = await addDbTransfer(body.title, body.successor);
    return NextResponse.json(transfer, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }
}
