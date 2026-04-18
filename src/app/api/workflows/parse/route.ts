import { NextRequest, NextResponse } from 'next/server';
import { getWorkflowJson } from '@/lib/runninghub';
import { parseWorkflowJson } from '@/lib/workflow-parser';
import { getApiKey as getStoredApiKey } from '@/lib/apikey-store';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { apiKey: bodyApiKey, workflowId } = body;

  if (!workflowId) {
    return NextResponse.json({ error: 'workflowId is required' }, { status: 400 });
  }

  // API Key 优先使用请求体传入的，否则回退到服务端存储
  const apiKey = bodyApiKey || getStoredApiKey();
  if (!apiKey) {
    return NextResponse.json({ error: 'apiKey is required. Please save your API Key first.' }, { status: 400 });
  }

  try {
    // 获取工作流 API 格式 JSON
    const result = await getWorkflowJson(apiKey, workflowId);

    if (result.code !== 0) {
      return NextResponse.json({
        error: `Failed to fetch workflow JSON: ${result.msg}`,
        code: result.code,
      }, { status: 400 });
    }

    // 解析节点
    const parsed = parseWorkflowJson(result.data.prompt);

    return NextResponse.json({
      imageNodes: parsed.imageNodes.map(n => ({
        nodeId: n.nodeId,
        classType: n.classType,
        title: n.title,
        imageFieldName: n.imageFieldName,
      })),
      textNodes: parsed.textNodes.map(n => ({
        nodeId: n.nodeId,
        classType: n.classType,
        title: n.title,
        textFieldName: n.textFieldName,
        promptType: n.promptType,
      })),
      allNodes: parsed.allNodes.map(n => ({
        nodeId: n.nodeId,
        classType: n.classType,
        title: n.title,
        fields: n.fields,
      })),
      rawJson: result.data.prompt,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
