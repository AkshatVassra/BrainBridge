import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const question = (body.question || '').toLowerCase();

    const isPaymentRelated = question.includes('payment') || question.includes('settlement');
    const answer = isPaymentRelated
      ? 'The current payment reconciliation flow matches processor settlements to the ledger, then routes delayed payouts and multi-currency exceptions to the Payments Operations queue. Theo owns the verified workflow, with Samira currently completing a continuity transfer.'
      : 'I can answer from approved knowledge only. The closest verified context is the organizational continuity repository; try asking about a workflow, owner, exception, or transfer plan.';

    return NextResponse.json({
      answer,
      confidence: isPaymentRelated ? 'High confidence' : 'Limited evidence',
      sources: isPaymentRelated
        ? ['Payment reconciliation workflow', 'Payments handbook v3', 'Payments platform continuity']
        : ['Knowledge repository'],
    });
  } catch (error) {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }
}
