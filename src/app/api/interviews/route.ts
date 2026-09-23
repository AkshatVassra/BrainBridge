import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    return NextResponse.json(
      {
        id: `i-${Date.now()}`,
        area: body.area || 'Platform reliability',
        mode: body.mode || 'text',
        status: 'In Progress',
        progress: 18,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }
}
