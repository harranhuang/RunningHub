import { NextRequest, NextResponse } from 'next/server';
import { getTestStatus } from '@/lib/test-manager';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get('sessionId');

  if (!sessionId) {
    return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
  }

  const session = getTestStatus(sessionId);
  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  // 计算性能统计
  const successTasks = session.tasks.filter(t => t.status === 'SUCCESS' && t.costTime !== null);
  const failedTasks = session.tasks.filter(t => t.status === 'FAILED');
  const runningTasks = session.tasks.filter(t => t.status === 'RUNNING' || t.status === 'QUEUED' || t.status === 'PENDING');
  const completedTasks = session.tasks.filter(t => t.status === 'SUCCESS' || t.status === 'FAILED' || t.status === 'CANCELLED');

  let performanceStats = null;

  // 仅当所有任务完成且至少有3个成功任务时才计算性能
  if (session.status !== 'RUNNING' && successTasks.length >= 3) {
    const costTimes = successTasks.map(t => t.costTime!);
    const maxTime = Math.max(...costTimes);
    const minTime = Math.min(...costTimes);

    // 去掉最高和最低后取平均
    const remaining = costTimes.filter(t => t !== maxTime && t !== minTime);
    const avgTime = remaining.length > 0
      ? remaining.reduce((a, b) => a + b, 0) / remaining.length
      : costTimes.reduce((a, b) => a + b, 0) / costTimes.length; // 如果全部相同则全算

    performanceStats = {
      maxTime,
      minTime,
      avgTime: Math.round(avgTime * 100) / 100,
      successCount: successTasks.length,
      failedCount: failedTasks.length,
    };
  } else if (session.status !== 'RUNNING' && successTasks.length > 0 && successTasks.length < 3) {
    // 成功任务少于3个，无法去掉最高最低
    const costTimes = successTasks.map(t => t.costTime!);
    performanceStats = {
      maxTime: Math.max(...costTimes),
      minTime: Math.min(...costTimes),
      avgTime: Math.round(costTimes.reduce((a, b) => a + b, 0) / costTimes.length * 100) / 100,
      successCount: successTasks.length,
      failedCount: failedTasks.length,
      note: '成功任务少于3个，未去掉最高最低值',
    };
  }

  return NextResponse.json({
    sessionId: session.id,
    status: session.status,
    totalTasks: session.totalTasks,
    runningCount: runningTasks.length,
    failedCount: failedTasks.length,
    completedCount: completedTasks.length,
    successCount: successTasks.length,
    tasks: session.tasks.map(t => ({
      id: t.id,
      taskId: t.taskId,
      status: t.status,
      costTime: t.costTime,
      error: t.error,
    })),
    performanceStats,
    workflowConfig: {
      id: session.workflowConfig.id,
      name: session.workflowConfig.name,
      workflowId: session.workflowConfig.workflowId,
    },
  });
}
