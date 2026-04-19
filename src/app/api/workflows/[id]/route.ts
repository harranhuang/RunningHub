import { NextRequest, NextResponse } from 'next/server';
import { deleteWorkflow } from '@/lib/workflow-store';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const deleted = await deleteWorkflow(id);
  if (!deleted) {
    return NextResponse.json({ error: 'Workflow not found' }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
