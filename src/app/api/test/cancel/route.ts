import { NextRequest, NextResponse } from 'next/server';
import { cancelTest } from '@/lib/test-manager';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { sessionId, apiKey: bodyApiKey } = body;

  if (!sessionId) {
    return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
  }

  const result = await cancelTest(request, sessionId, bodyApiKey);

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}
