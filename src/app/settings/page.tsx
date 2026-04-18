'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { Separator } from '@/components/ui/separator';
import { Trash2, Plus, Loader2, Image, Type, CheckCircle2, XCircle } from 'lucide-react';

// Types
interface CharacterNodeConfig {
  nodeId: string;
  fieldName: string;
}

interface SceneNodeConfig {
  nodeId: string;
  fieldName: string;
}

interface TextNodeConfig {
  nodeId: string;
  fieldName: string;
  promptType: 'positive' | 'negative' | 'unknown';
}

interface WorkflowConfig {
  id: string;
  name: string;
  workflowId: string;
  prompt: string;
  characterNodes: CharacterNodeConfig[];
  sceneNodes: SceneNodeConfig[];
  textNodes: TextNodeConfig[];
  createdAt: string;
}

interface ParsedImageNode {
  nodeId: string;
  classType: string;
  title: string;
  imageFieldName: string;
}

interface ParsedTextNode {
  nodeId: string;
  classType: string;
  title: string;
  textFieldName: string;
  promptType: 'positive' | 'negative' | 'unknown';
}

type ImageNodeRole = 'none' | 'character' | 'scene';

export default function SettingsPage() {
  const [apiKey, setApiKey] = useState('');
  const [apiKeySaved, setApiKeySaved] = useState(false);
  const [workflows, setWorkflows] = useState<WorkflowConfig[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null);

  // 新增工作流表单
  const [newName, setNewName] = useState('');
  const [newWorkflowId, setNewWorkflowId] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parsedImageNodes, setParsedImageNodes] = useState<ParsedImageNode[]>([]);
  const [parsedTextNodes, setParsedTextNodes] = useState<ParsedTextNode[]>([]);
  const [imageNodeRoles, setImageNodeRoles] = useState<Record<string, ImageNodeRole>>({});
  const [newPrompt, setNewPrompt] = useState('');
  const [parseStep, setParseStep] = useState<'input' | 'config'>('input');

  // 加载 API Key 状态（通过 API 查询服务端存储）
  useEffect(() => {
    fetch('/api/apikey')
      .then(res => res.json())
      .then(data => {
        if (data.hasApiKey) {
          setApiKeySaved(true);
        }
      })
      .catch(() => {
        // 忽略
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

  // 保存 API Key（通过 API 存储到服务端）
  const saveApiKeyFn = async () => {
    if (!apiKey.trim()) return;
    try {
      const res = await fetch('/api/apikey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey.trim() }),
      });
      if (res.ok) {
        setApiKeySaved(true);
      } else {
        alert('保存失败');
      }
    } catch {
      alert('保存请求失败');
    }
  };

  // 解析工作流节点
  const parseWorkflow = async () => {
    if (!newWorkflowId.trim()) return;
    // 需要输入框中有 API Key，或已保存过 API Key
    if (!apiKey.trim() && !apiKeySaved) return;
    setIsParsing(true);
    try {
      const res = await fetch('/api/workflows/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: apiKey.trim() || undefined, // 空则让服务端回退读取已存储的 key
          workflowId: newWorkflowId.trim(),
        }),
      });
      const data = await res.json();

      if (data.error) {
        alert('解析失败: ' + data.error);
        return;
      }

      setParsedImageNodes(data.imageNodes || []);
      setParsedTextNodes(data.textNodes || []);

      // 初始化角色分配
      const roles: Record<string, ImageNodeRole> = {};
      for (const node of data.imageNodes || []) {
        roles[node.nodeId] = 'none';
      }
      setImageNodeRoles(roles);

      // 预设提示词
      const positiveNodes = (data.textNodes || []).filter(
        (n: ParsedTextNode) => n.promptType === 'positive'
      );
      if (positiveNodes.length > 0 && !newPrompt) {
        setNewPrompt('');
      }

      setParseStep('config');
    } catch (error) {
      alert('解析请求失败');
    } finally {
      setIsParsing(false);
    }
  };

  // 保存工作流配置
  const saveWorkflow = async () => {
    if (!newName.trim()) {
      alert('请输入工作流名称');
      return;
    }

    // 校验图片节点角色分配：如果有图片节点但全部未分配，提示用户
    if (parsedImageNodes.length > 0 && parsedImageNodes.every(n => imageNodeRoles[n.nodeId] === 'none')) {
      alert('存在图片输入节点但未分配角色，请至少为一个图片节点分配"角色图"或"场景图"');
      return;
    }

    const characterNodes: CharacterNodeConfig[] = [];
    const sceneNodes: SceneNodeConfig[] = [];

    for (const node of parsedImageNodes) {
      const role = imageNodeRoles[node.nodeId];
      if (role === 'character') {
        characterNodes.push({ nodeId: node.nodeId, fieldName: node.imageFieldName });
      } else if (role === 'scene') {
        sceneNodes.push({ nodeId: node.nodeId, fieldName: node.imageFieldName });
      }
    }

    const res = await fetch('/api/workflows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName.trim(),
        workflowId: newWorkflowId.trim(),
        prompt: newPrompt,
        characterNodes,
        sceneNodes,
        textNodes: parsedTextNodes.map(n => ({
        nodeId: n.nodeId,
        fieldName: n.textFieldName,
        promptType: n.promptType,
      })),
      }),
    });

    if (res.ok) {
      resetForm();
      fetchWorkflows();
    } else {
      const data = await res.json();
      alert('保存失败: ' + data.error);
    }
  };

  // 删除工作流
  const deleteWorkflow = async (id: string) => {
    if (!confirm('确定要删除此工作流配置吗？')) return;
    const res = await fetch(`/api/workflows/${id}`, { method: 'DELETE' });
    if (res.ok) {
      fetchWorkflows();
      if (selectedWorkflowId === id) {
        setSelectedWorkflowId(null);
      }
    }
  };

  // 重置表单
  const resetForm = () => {
    setNewName('');
    setNewWorkflowId('');
    setParsedImageNodes([]);
    setParsedTextNodes([]);
    setImageNodeRoles({});
    setNewPrompt('');
    setParseStep('input');
  };

  const selectedWorkflow = workflows.find(w => w.id === selectedWorkflowId);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* API Key 区域 */}
      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">RunningHub API Key</CardTitle>
          <CardDescription className="text-xs">
            API Key 安全存储在服务端，重启服务后仍可使用
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3 items-center">
            <Input
              type="password"
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                setApiKeySaved(false);
              }}
              placeholder="输入 32 位 API Key"
              className="max-w-md font-mono text-sm"
            />
            <Button onClick={saveApiKeyFn} disabled={!apiKey.trim()} size="sm">
              {apiKeySaved ? '已保存' : '保存'}
            </Button>
            {apiKeySaved && (
              <CheckCircle2 className="h-4 w-4 text-primary" />
            )}
          </div>
        </CardContent>
      </Card>

      {/* 工作流管理：左右布局 */}
      <div className="flex gap-6">
        {/* 左侧：工作流列表 */}
        <div className="w-72 flex-shrink-0">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">工作流列表</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ScrollArea className="h-[500px]">
                {workflows.length === 0 ? (
                  <div className="px-4 py-8 text-center text-muted-foreground text-sm">
                    暂无工作流，请在右侧添加
                  </div>
                ) : (
                  <div className="px-2">
                    {workflows.map((wf) => (
                      <div
                        key={wf.id}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-md cursor-pointer text-sm transition-colors ${
                          selectedWorkflowId === wf.id
                            ? 'bg-accent text-accent-foreground'
                            : 'hover:bg-accent/50'
                        }`}
                        onClick={() => setSelectedWorkflowId(wf.id)}
                      >
                        <span className="truncate flex-1">{wf.name}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 ml-2 text-muted-foreground hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteWorkflow(wf.id);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </div>

        {/* 右侧：工作流设置 */}
        <div className="flex-1 min-w-0">
          {/* 已选工作流详情 */}
          {selectedWorkflow && (
            <Card className="mb-6">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium">{selectedWorkflow.name}</CardTitle>
                  <Badge variant="secondary" className="text-xs">
                    ID: {selectedWorkflow.workflowId}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <span className="text-xs text-muted-foreground">角色图节点: </span>
                  {selectedWorkflow.characterNodes.length > 0 ? (
                    selectedWorkflow.characterNodes.map(n => (
                      <Badge key={n.nodeId} variant="outline" className="ml-1 text-xs">
                        <Image className="h-3 w-3 mr-1" />
                        Node {n.nodeId}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">无</span>
                  )}
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">场景图节点: </span>
                  {selectedWorkflow.sceneNodes.length > 0 ? (
                    selectedWorkflow.sceneNodes.map(n => (
                      <Badge key={n.nodeId} variant="outline" className="ml-1 text-xs">
                        <Image className="h-3 w-3 mr-1" />
                        Node {n.nodeId}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">无</span>
                  )}
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">文本节点: </span>
                  {selectedWorkflow.textNodes.length > 0 ? (
                    selectedWorkflow.textNodes.map(n => (
                      <Badge key={n.nodeId} variant="outline" className="ml-1 text-xs">
                        <Type className="h-3 w-3 mr-1" />
                        Node {n.nodeId} ({n.promptType === 'positive' ? '正向' : n.promptType === 'negative' ? '负向' : '未知'})
                      </Badge>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">无</span>
                  )}
                </div>
                {selectedWorkflow.prompt && (
                  <div>
                    <span className="text-xs text-muted-foreground">预设提示词: </span>
                    <p className="text-xs mt-1 p-2 bg-muted rounded">{selectedWorkflow.prompt}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* 新增工作流 */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">新增工作流</CardTitle>
              <CardDescription className="text-xs">
                输入 Workflow ID 后，系统自动从 RunningHub 获取并解析节点结构
              </CardDescription>
            </CardHeader>
            <CardContent>
              {parseStep === 'input' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="wf-name" className="text-xs">工作流名称</Label>
                      <Input
                        id="wf-name"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="例如：SDXL 图生图 v2"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="wf-id" className="text-xs">Workflow ID</Label>
                      <Input
                        id="wf-id"
                        value={newWorkflowId}
                        onChange={(e) => setNewWorkflowId(e.target.value)}
                        placeholder="例如：1904136902449209346"
                        className="font-mono text-sm"
                      />
                    </div>
                  </div>
                  <Button
                    onClick={parseWorkflow}
                    disabled={!newName.trim() || !newWorkflowId.trim() || (!apiKey.trim() && !apiKeySaved) || isParsing}
                    size="sm"
                  >
                    {isParsing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        解析中...
                      </>
                    ) : (
                      <>
                        解析工作流节点
                      </>
                    )}
                  </Button>
                  {!apiKey.trim() && !apiKeySaved && (
                    <p className="text-xs text-destructive">请先在顶部输入并保存 API Key</p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* 解析结果 - 配置节点 */}
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium">节点配置</h3>
                    <Button variant="ghost" size="sm" onClick={resetForm}>
                      返回
                    </Button>
                  </div>

                  <Separator />

                  {/* 图片节点 */}
                  {parsedImageNodes.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        图片输入节点 (LoadImage)
                      </h4>
                      {parsedImageNodes.map((node) => (
                        <div
                          key={node.nodeId}
                          className="flex items-center gap-4 p-3 rounded-md bg-muted/50"
                        >
                          <div className="flex-1">
                            <div className="text-sm font-medium">Node {node.nodeId}</div>
                            <div className="text-xs text-muted-foreground">{node.title}</div>
                          </div>
                          <Select
                            value={imageNodeRoles[node.nodeId] || 'none'}
                            onValueChange={(value: ImageNodeRole) =>
                              setImageNodeRoles(prev => ({ ...prev, [node.nodeId]: value }))
                            }
                          >
                            <SelectTrigger className="w-36">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">未分配</SelectItem>
                              <SelectItem value="character">角色图</SelectItem>
                              <SelectItem value="scene">场景图</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 文本节点 */}
                  {parsedTextNodes.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        文本节点 (CLIPTextEncode)
                      </h4>
                      {parsedTextNodes.map((node) => (
                        <div
                          key={node.nodeId}
                          className="flex items-center gap-4 p-3 rounded-md bg-muted/50"
                        >
                          <div className="flex-1">
                            <div className="text-sm font-medium">Node {node.nodeId}</div>
                            <div className="text-xs text-muted-foreground">
                              {node.title} — {node.promptType === 'positive' ? '正向提示词' : node.promptType === 'negative' ? '负向提示词(留空)' : '未知类型(将填入提示词)'}
                            </div>
                          </div>
                          <Badge variant={node.promptType === 'positive' ? 'default' : 'secondary'} className="text-xs">
                            {node.promptType === 'positive' ? '正向' : node.promptType === 'negative' ? '负向(留空)' : '未知(填入提示词)'}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 提示词输入 - 只要有非负向文本节点就显示 */}
                  {parsedTextNodes.some(n => n.promptType !== 'negative') && (
                    <div className="space-y-2">
                      <Label htmlFor="prompt" className="text-xs">正向提示词（所有正向及未知类型文本节点统一使用）</Label>
                      <Textarea
                        id="prompt"
                        value={newPrompt}
                        onChange={(e) => setNewPrompt(e.target.value)}
                        placeholder="输入正向提示词..."
                        rows={3}
                      />
                    </div>
                  )}

                  <Separator />

                  <div className="flex items-center gap-3">
                    <Button onClick={saveWorkflow} size="sm">
                      保存工作流配置
                    </Button>
                    <Button variant="outline" size="sm" onClick={resetForm}>
                      取消
                    </Button>
                  </div>

                  {parsedImageNodes.length === 0 && parsedTextNodes.length === 0 && (
                    <div className="flex items-center gap-2 text-destructive text-sm">
                      <XCircle className="h-4 w-4" />
                      未找到可配置的图片或文本节点
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
