import { NextRequest, NextResponse } from 'next/server';
import { saveApiKey, getApiKey, deleteApiKey } from '@/lib/apikey-store';

export async function GET() {
  const apiKey = getApiKey();
  return NextResponse.json({
    hasApiKey: !!apiKey,
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { apiKey } = body;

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
