'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import {
  Play,
  Square,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  Timer,
  TrendingUp,
  ArrowDown,
  ArrowUp,
  Activity,
} from 'lucide-react';

// Types
interface WorkflowConfig {
  id: string;
  name: string;
  workflowId: string;
  prompt: string;
  characterNodes: Array<{ nodeId: string; fieldName: string }>;
  sceneNodes: Array<{ nodeId: string; fieldName: string }>;
  textNodes: Array<{ nodeId: string; fieldName: string; promptType: string }>;
}

interface TaskInfo {
  id: string;
  taskId: string | null;
  status: string;
  costTime: number | null;
  error: string | null;
}

interface PerformanceStats {
  maxTime: number;
  minTime: number;
  avgTime: number;
  successCount: number;
  failedCount: number;
  note?: string;
}

interface TestStatus {
  sessionId: string;
  status: 'RUNNING' | 'COMPLETED' | 'CANCELLED';
  totalTasks: number;
  runningCount: number;
  failedCount: number;
  completedCount: number;
  successCount: number;
  instanceType: string;
  tasks: TaskInfo[];
  performanceStats: PerformanceStats | null;
  workflowConfig: {
    id: string;
    name: string;
    workflowId: string;
  };
}

export default function HomePage() {
  const [workflows, setWorkflows] = useState<WorkflowConfig[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>('');
  const [taskCount, setTaskCount] = useState<string>('5');
  const [instanceType, setInstanceType] = useState<string>('plus');
  const [isTesting, setIsTesting] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<TestStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  // API Key 状态（通过 API 查询服务端存储）
  const [hasApiKey, setHasApiKey] = useState(false);

  // 检查 API Key 是否已配置
  useEffect(() => {
    fetch('/api/apikey')
      .then(res => res.json())
      .then(data => {
        setHasApiKey(data.hasApiKey || false);
      })
      .catch(() => {
        setHasApiKey(false);
      });
  }, []);

  // 加载工作流列表
  const fetchWorkflows = useCallback(async () => {
    const res = await fetch('/api/workflows');
    const data = await res.json();
    setWorkflows(data.workflows || []);
  }, []);

  useEffect(() => {
    fetchWorkflows();
  }, [fetchWorkflows]);

  // 轮询测试状态
  useEffect(() => {
    if (sessionId && isTesting) {
      pollRef.current = setInterval(async () => {
        try {
          const res = await fetch(`/api/test/status?sessionId=${sessionId}`);
          const data = await res.json();
          if (data.error) {
            setError(data.error);
            setIsTesting(false);
            return;
          }
          setTestStatus(data);
          if (data.status !== 'RUNNING') {
            setIsTesting(false);
            if (pollRef.current) {
              clearInterval(pollRef.current);
              pollRef.current = null;
            }
          }
        } catch {
          setError('状态查询失败，请检查网络');
          setIsTesting(false);
        }
      }, 3000);
    }

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [sessionId, isTesting]);

  // 开始测试
  const startTestFn = async () => {
    const count = Number(taskCount);
    if (!selectedWorkflowId || isNaN(count) || count < 1 || count > 100) return;

    setError(null);
    setTestStatus(null);
    setSessionId(null);
    setIsTesting(true);

    try {
      const res = await fetch('/api/test/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workflowConfigId: selectedWorkflowId,
          taskCount: count,
          instanceType: instanceType || undefined,
        }),
      });

      const data = await res.json();
      if (data.error) {
        setError(data.error);
        setIsTesting(false);
        return;
      }

      setSessionId(data.sessionId);
    } catch {
      setError('启动测试失败，请检查网络和 API Key');
      setIsTesting(false);
    }
  };

  // 取消测试
  const cancelTestFn = async () => {
    if (!sessionId) return;
    try {
      await fetch('/api/test/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
    } catch {
      // 忽略
    }
  };

  const selectedWorkflow = workflows.find(w => w.id === selectedWorkflowId);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'SUCCESS':
        return <CheckCircle2 className="h-3.5 w-3.5 text-primary" />;
      case 'FAILED':
        return <XCircle className="h-3.5 w-3.5 text-destructive" />;
      case 'CANCELLED':
        return <AlertCircle className="h-3.5 w-3.5 text-muted-foreground" />;
      case 'RUNNING':
      case 'QUEUED':
      case 'PENDING':
        return <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />;
      default:
        return null;
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
      SUCCESS: 'default',
      FAILED: 'destructive',
      RUNNING: 'secondary',
      QUEUED: 'secondary',
      PENDING: 'outline',
      CANCELLED: 'outline',
    };
    return (
      <Badge variant={variants[status] || 'outline'} className="text-xs">
        {status === 'SUCCESS' ? '成功' :
         status === 'FAILED' ? '失败' :
         status === 'RUNNING' ? '运行中' :
         status === 'QUEUED' ? '排队中' :
         status === 'PENDING' ? '等待中' :
         status === 'CANCELLED' ? '已取消' : status}
      </Badge>
    );
  };

  const progressPercent = testStatus
    ? Math.round((testStatus.completedCount / testStatus.totalTasks) * 100)
    : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* 工作流选择与测试控制 */}
      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">性能测试</CardTitle>
          <CardDescription className="text-xs">
            选择工作流并发起并行测试，测量任务执行耗时
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* API Key 状态 */}
          {!hasApiKey && (
            <div className="flex items-center gap-2 mb-4 pb-4 border-b border-border text-sm">
              <AlertCircle className="h-4 w-4 text-destructive flex-shrink-0" />
              <span className="text-muted-foreground">未检测到 API Key，请先</span>
              <a href="/settings" className="text-primary hover:underline font-medium">前往设置页配置</a>
            </div>
          )}

          <div className="flex items-end gap-4">
            <div className="space-y-2 flex-1">
              <Label className="text-xs">工作流</Label>
              <Select
                value={selectedWorkflowId}
                onValueChange={setSelectedWorkflowId}
                disabled={isTesting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="选择工作流..." />
                </SelectTrigger>
                <SelectContent>
                  {workflows.map((wf) => (
                    <SelectItem key={wf.id} value={wf.id}>
                      {wf.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 w-32">
              <Label className="text-xs">并行数 (1-100)</Label>
              <Input
                type="number"
                min={1}
                max={100}
                value={taskCount}
                onChange={(e) => {
                  const val = e.target.value;
                  // 允许清空和输入，在提交时再做范围校验
                  if (val === '' || val === '-') {
                    setTaskCount(val);
                  } else {
                    const num = Number(val);
                    if (!isNaN(num)) {
                      setTaskCount(val);
                    }
                  }
                }}
                onBlur={() => {
                  // 失去焦点时，确保值在 1-100 范围内
                  const num = Number(taskCount);
                  if (isNaN(num) || num < 1) setTaskCount('1');
                  else if (num > 100) setTaskCount('100');
                }}
                disabled={isTesting}
              />
            </div>
            <div className="space-y-2 w-36">
              <Label className="text-xs">实例类型</Label>
              <Select
                value={instanceType}
                onValueChange={setInstanceType}
                disabled={isTesting}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="plus">Plus (48G显存)</SelectItem>
                  <SelectItem value="standard">Standard (24G显存)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {!isTesting ? (
              <Button
                onClick={startTestFn}
                disabled={!selectedWorkflowId || !taskCount || Number(taskCount) < 1 || !hasApiKey}
                size="default"
              >
                <Play className="h-4 w-4 mr-1.5" />
                测试性能
              </Button>
            ) : (
              <Button variant="destructive" onClick={cancelTestFn} size="default">
                <Square className="h-4 w-4 mr-1.5" />
                取消测试
              </Button>
            )}
          </div>

          {/* 选中工作流信息 */}
          {selectedWorkflow && !isTesting && !testStatus && (
            <div className="mt-4 p-3 rounded-md bg-muted/50 text-xs text-muted-foreground space-y-1">
              <div>角色图节点: {selectedWorkflow.characterNodes.length} 个 | 场景图节点: {selectedWorkflow.sceneNodes.length} 个</div>
              <div>文本节点: {selectedWorkflow.textNodes.length} 个 (正向: {selectedWorkflow.textNodes.filter(n => n.promptType === 'positive').length}, 负向: {selectedWorkflow.textNodes.filter(n => n.promptType === 'negative').length})</div>
              {selectedWorkflow.prompt && <div>提示词: {selectedWorkflow.prompt.substring(0, 100)}{selectedWorkflow.prompt.length > 100 ? '...' : ''}</div>}
            </div>
          )}

          {error && (
            <div className="mt-4 p-3 rounded-md bg-destructive/10 text-destructive text-sm flex items-center gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 测试状态 */}
      {(isTesting || testStatus) && testStatus && (
        <>
          {/* 状态概览 */}
          <Card className="mb-4">
            <CardContent className="pt-4">
              <div className="space-y-4">
                {/* 进度条 */}
                <div>
                  <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                    <span>进度</span>
                    <span>{testStatus.completedCount}/{testStatus.totalTasks} 完成</span>
                  </div>
                  <Progress value={progressPercent} className="h-2" />
                </div>

                {/* 统计数字 */}
                <div className="grid grid-cols-4 gap-4">
                  <div className="text-center p-3 rounded-md bg-muted/50">
                    <div className="text-lg font-semibold">{testStatus.totalTasks}</div>
                    <div className="text-xs text-muted-foreground">总任务数</div>
                  </div>
                  <div className="text-center p-3 rounded-md bg-muted/50">
                    <div className="text-lg font-semibold text-muted-foreground">{testStatus.runningCount}</div>
                    <div className="text-xs text-muted-foreground">进行中</div>
                  </div>
                  <div className="text-center p-3 rounded-md bg-muted/50">
                    <div className="text-lg font-semibold text-primary">{testStatus.successCount}</div>
                    <div className="text-xs text-muted-foreground">已成功</div>
                  </div>
                  <div className="text-center p-3 rounded-md bg-muted/50">
                    <div className="text-lg font-semibold text-destructive">{testStatus.failedCount}</div>
                    <div className="text-xs text-muted-foreground">已失败</div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 任务列表 */}
          <Card className="mb-4">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">任务状态列表</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ScrollArea className="h-[300px]">
                <div className="px-4 pb-4 space-y-1">
                  {testStatus.tasks.map((task, index) => (
                    <div
                      key={task.id}
                      className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-muted/50 text-sm"
                    >
                      <span className="text-xs text-muted-foreground w-8 text-right">#{index + 1}</span>
                      {getStatusIcon(task.status)}
                      <span className="font-mono text-xs text-muted-foreground flex-1 truncate">
                        {task.taskId || '-'}
                      </span>
                      {getStatusBadge(task.status)}
                      {task.costTime !== null && (
                        <span className="text-xs text-muted-foreground w-20 text-right">
                          {Number(task.costTime).toFixed(2)}s
                        </span>
                      )}
                      {task.error && (
                        <span className="text-xs text-destructive truncate max-w-48" title={task.error}>
                          {task.error}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>

          {/* 性能统计结果 */}
          {testStatus.performanceStats && testStatus.status !== 'RUNNING' && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  性能统计
                </CardTitle>
                <CardDescription className="text-xs">
                  基于 {testStatus.performanceStats.successCount} 个成功任务的服务端耗时
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-6">
                  <div className="text-center p-4 rounded-lg border border-border">
                    <ArrowDown className="h-5 w-5 mx-auto mb-2 text-muted-foreground" />
                    <div className="text-2xl font-bold">{Number(testStatus.performanceStats.minTime).toFixed(2)}s</div>
                    <div className="text-xs text-muted-foreground mt-1">最短耗时</div>
                  </div>
                  <div className="text-center p-4 rounded-lg border-2 border-primary">
                    <Timer className="h-5 w-5 mx-auto mb-2 text-primary" />
                    <div className="text-2xl font-bold text-primary">{Number(testStatus.performanceStats.avgTime).toFixed(2)}s</div>
                    <div className="text-xs text-muted-foreground mt-1">平均耗时 (去极值)</div>
                  </div>
                  <div className="text-center p-4 rounded-lg border border-border">
                    <ArrowUp className="h-5 w-5 mx-auto mb-2 text-muted-foreground" />
                    <div className="text-2xl font-bold">{Number(testStatus.performanceStats.maxTime).toFixed(2)}s</div>
                    <div className="text-xs text-muted-foreground mt-1">最长耗时</div>
                  </div>
                </div>
                {testStatus.performanceStats.note && (
                  <p className="text-xs text-muted-foreground mt-3 text-center">
                    {testStatus.performanceStats.note}
                  </p>
                )}
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span>成功: {testStatus.performanceStats.successCount} | 失败: {testStatus.performanceStats.failedCount}</span>
                  <span>工作流: {testStatus.workflowConfig.name} | 实例: {testStatus.instanceType === 'plus' ? 'Plus (48G)' : 'Standard (24G)'}</span>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* 空状态 */}
      {!isTesting && !testStatus && workflows.length === 0 && (
        <Card>
          <CardContent className="pt-8 pb-8 text-center">
            <TrendingUp className="h-10 w-10 mx-auto mb-3 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              尚未配置任何工作流
            </p>
            <a href="/settings" className="text-sm text-primary hover:underline mt-2 inline-block">
              前往设置页面添加工作流
            </a>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
