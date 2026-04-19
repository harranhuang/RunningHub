import { NextRequest, NextResponse } from 'next/server';
import { saveApiKey, getApiKey, deleteApiKey } from '@/lib/apikey-store';

export async function GET() {
  const apiKey = getApiKey();
  return NextResponse.json({
    hasApiKey: !!apiKey,
  });
}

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
  const apiKey = payload.apiKey;

  if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) {
    return NextResponse.json({ error: 'API Key is required' }, { status: 400 });
  }

  saveApiKey(apiKey.trim());
  return NextResponse.json({ success: true });
}

export async function DELETE() {
  deleteApiKey();
  return NextResponse.json({ success: true });
}
