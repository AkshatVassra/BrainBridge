import { NextResponse } from 'next/server';
import { getActivity } from '@/lib/data';

export async function GET() {
  return NextResponse.json(getActivity());
}
