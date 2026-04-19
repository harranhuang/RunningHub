import { NextRequest, NextResponse } from 'next/server';
import { cancelTest } from '@/lib/test-manager';

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId : '';
  const bodyApiKey = typeof payload.apiKey === 'string' ? payload.apiKey.trim() : undefined;

  if (!sessionId.trim()) {
    return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
  }

  const result = await cancelTest(request, sessionId.trim(), bodyApiKey);

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}
