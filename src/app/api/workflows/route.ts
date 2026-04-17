import { NextRequest, NextResponse } from 'next/server';
import { getAllWorkflows, addWorkflow } from '@/lib/workflow-store';

export async function GET() {
  const workflows = getAllWorkflows();
  return NextResponse.json({ workflows });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { name, workflowId, prompt, characterNodes, sceneNodes, textNodes } = body;

  if (!name || !workflowId) {
    return NextResponse.json({ error: 'name and workflowId are required' }, { status: 400 });
  }

  const id = `wf_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

  const config = {
    id,
    name,
    workflowId,
    prompt: prompt || '',
    characterNodes: characterNodes || [],
    sceneNodes: sceneNodes || [],
    textNodes: textNodes || [],
    createdAt: new Date().toISOString(),
  };

  addWorkflow(config);
  return NextResponse.json({ workflow: config });
}
