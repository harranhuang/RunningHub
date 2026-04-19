import { NextRequest, NextResponse } from 'next/server';
import { getAllWorkflows, addWorkflow } from '@/lib/workflow-store';

function normalizeImageNodes(nodes: unknown): Array<{ nodeId: string; fieldName: string }> {
  if (!Array.isArray(nodes)) return [];
  return nodes.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const node = item as Record<string, unknown>;
    if (typeof node.nodeId !== 'string' || typeof node.fieldName !== 'string') return [];
    return [{ nodeId: node.nodeId, fieldName: node.fieldName }];
  });
}

function normalizeTextNodes(
  nodes: unknown
): Array<{ nodeId: string; fieldName: string; promptType: 'positive' | 'negative' | 'unknown' }> {
  if (!Array.isArray(nodes)) return [];
  return nodes.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const node = item as Record<string, unknown>;
    if (typeof node.nodeId !== 'string' || typeof node.fieldName !== 'string') return [];
    const promptType = node.promptType;
    const normalizedPromptType =
      promptType === 'positive' || promptType === 'negative' || promptType === 'unknown'
        ? promptType
        : 'unknown';
    return [{ nodeId: node.nodeId, fieldName: node.fieldName, promptType: normalizedPromptType }];
  });
}

export async function GET() {
  const workflows = getAllWorkflows();
  return NextResponse.json({ workflows });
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
  const name = payload.name;
  const workflowId = payload.workflowId;
  const prompt = payload.prompt;
  const characterNodes = payload.characterNodes;
  const sceneNodes = payload.sceneNodes;
  const textNodes = payload.textNodes;

  if (typeof name !== 'string' || !name.trim() || typeof workflowId !== 'string' || !workflowId.trim()) {
    return NextResponse.json({ error: 'name and workflowId are required' }, { status: 400 });
  }

  const id = `wf_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

  const config = {
    id,
    name: name.trim(),
    workflowId: workflowId.trim(),
    prompt: typeof prompt === 'string' ? prompt : '',
    characterNodes: normalizeImageNodes(characterNodes),
    sceneNodes: normalizeImageNodes(sceneNodes),
    textNodes: normalizeTextNodes(textNodes),
    createdAt: new Date().toISOString(),
  };

  await addWorkflow(config);
  return NextResponse.json({ workflow: config });
}
