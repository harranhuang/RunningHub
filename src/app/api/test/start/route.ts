import { NextRequest, NextResponse } from 'next/server';
import { startTest } from '@/lib/test-manager';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { workflowConfigId, taskCount, apiKey: bodyApiKey, instanceType } = body;

  if (!workflowConfigId || !taskCount) {
    return NextResponse.json({ error: 'workflowConfigId and taskCount are required' }, { status: 400 });
  }

  const count = Number(taskCount);
  if (isNaN(count) || !Number.isInteger(count) || count < 1 || count > 100) {
    return NextResponse.json({ error: 'taskCount must be an integer between 1 and 100' }, { status: 400 });
  }

  // 验证 instanceType 值：仅 "plus" 有效，"standard" 或空表示标准模式（不传 instanceType）
  const resolvedInstanceType = instanceType === 'plus' ? 'plus' : undefined;

  const result = await startTest(request, workflowConfigId, count, bodyApiKey, resolvedInstanceType);

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ sessionId: result.sessionId });
}
