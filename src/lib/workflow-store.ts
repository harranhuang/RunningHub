/**
 * 工作流配置的服务端存储
 * 使用 JSON 文件持久化到磁盘
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';

export interface CharacterNodeConfig {
  nodeId: string;
  fieldName: string; // "image"
}

export interface SceneNodeConfig {
  nodeId: string;
  fieldName: string; // "image"
}

export interface TextNodeConfig {
  nodeId: string;
  fieldName: string; // "text"
  promptType: 'positive' | 'negative' | 'unknown';
}

export interface WorkflowConfig {
  id: string;
  name: string;
  workflowId: string;
  prompt: string; // 统一提示词，填入所有正向提示词节点
  characterNodes: CharacterNodeConfig[];
  sceneNodes: SceneNodeConfig[];
  textNodes: TextNodeConfig[];
  createdAt: string;
}

interface WorkflowStore {
  workflows: WorkflowConfig[];
}

const CONFIG_PATH = join(process.cwd(), 'data', 'workflows.json');
let writeQueue: Promise<void> = Promise.resolve();

function ensureDataDir(): void {
  const dir = join(process.cwd(), 'data');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

function readStore(): WorkflowStore {
  ensureDataDir();
  if (!existsSync(CONFIG_PATH)) {
    return { workflows: [] };
  }
  try {
    const content = readFileSync(CONFIG_PATH, 'utf-8');
    return JSON.parse(content);
  } catch {
    return { workflows: [] };
  }
}

function writeStore(store: WorkflowStore): void {
  ensureDataDir();
  writeFileSync(CONFIG_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

export function getAllWorkflows(): WorkflowConfig[] {
  return readStore().workflows;
}

export function getWorkflowById(id: string): WorkflowConfig | undefined {
  return readStore().workflows.find(w => w.id === id);
}

function enqueueWrite<T>(operation: () => T): Promise<T> {
  const run = writeQueue.then(() => operation());
  writeQueue = run.then(() => undefined, () => undefined);
  return run;
}

export async function addWorkflow(config: WorkflowConfig): Promise<void> {
  await enqueueWrite(() => {
    const store = readStore();
    store.workflows.push(config);
    writeStore(store);
  });
}

export async function deleteWorkflow(id: string): Promise<boolean> {
  return enqueueWrite(() => {
    const store = readStore();
    const index = store.workflows.findIndex(w => w.id === id);
    if (index === -1) return false;
    store.workflows.splice(index, 1);
    writeStore(store);
    return true;
  });
}

export async function updateWorkflow(id: string, updates: Partial<WorkflowConfig>): Promise<WorkflowConfig | null> {
  return enqueueWrite(() => {
    const store = readStore();
    const index = store.workflows.findIndex(w => w.id === id);
    if (index === -1) return null;
    store.workflows[index] = { ...store.workflows[index], ...updates };
    writeStore(store);
    return store.workflows[index];
  });
}
