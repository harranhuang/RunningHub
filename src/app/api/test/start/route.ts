import { NextRequest, NextResponse } from 'next/server';
import { startTest } from '@/lib/test-manager';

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
  const workflowConfigId = typeof payload.workflowConfigId === 'string' ? payload.workflowConfigId : '';
  const rawTaskCount = payload.taskCount;
  const bodyApiKey = typeof payload.apiKey === 'string' ? payload.apiKey : undefined;
  const instanceType = payload.instanceType;

  if (!workflowConfigId.trim() || rawTaskCount === undefined || rawTaskCount === null) {
    return NextResponse.json({ error: 'workflowConfigId and taskCount are required' }, { status: 400 });
  }

  const count = Number(rawTaskCount);
  if (isNaN(count) || !Number.isInteger(count) || count < 1 || count > 100) {
    return NextResponse.json({ error: 'taskCount must be an integer between 1 and 100' }, { status: 400 });
  }

  // 验证 instanceType 值：仅 "plus" 有效，"standard" 或空表示标准模式（不传 instanceType）
  const resolvedInstanceType = instanceType === 'plus' ? 'plus' : undefined;

  const result = await startTest(
    request,
    workflowConfigId.trim(),
    count,
    bodyApiKey?.trim() || undefined,
    resolvedInstanceType
  );

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ sessionId: result.sessionId });
}
