import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(/(?:^|;\s*)rh_api_key=([^;]*)/);
  const apiKey = match ? decodeURIComponent(match[1]) : null;

  return NextResponse.json({
    hasApiKey: !!apiKey,
    // 不返回实际 key 值，仅返回是否存在
  });
}
