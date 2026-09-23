import { NextRequest, NextResponse } from 'next/server';
import { addTransfer, getTransfers } from '@/lib/data';

export async function GET() {
  return NextResponse.json(getTransfers());
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    if (!body.title || !body.successor) {
      return NextResponse.json({ error: 'Title and successor are required' }, { status: 400 });
    }
    const transfer = addTransfer(body.title, body.successor);
    return NextResponse.json(transfer, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }
}
