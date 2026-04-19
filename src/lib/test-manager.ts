/**
 * 测试执行管理器
 * 管理并行任务的生命周期：提交、轮询、取消、统计
 */

import { createTask, queryTaskStatus, queryTaskOutputs, uploadFile, cancelTask, getWorkflowJson } from '@/lib/runninghub';
import { getWorkflowById, type WorkflowConfig } from '@/lib/workflow-store';
import { getApiKey as getStoredApiKey } from '@/lib/apikey-store';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { randomInt } from 'crypto';

export type TaskStatus = 'PENDING' | 'RUNNING' | 'QUEUED' | 'SUCCESS' | 'FAILED' | 'CANCELLED';

export interface TestTask {
  id: string; // 本地生成的 ID
  taskId: string | null; // RunningHub 返回的 taskId
  status: TaskStatus;
  costTime: number | null; // taskCostTime (秒)，仅 SUCCESS 时有值
  error: string | null;
  submittedAt: number; // timestamp
}

export interface TestSession {
  id: string;
  workflowConfig: WorkflowConfig;
  totalTasks: number;
  tasks: TestTask[];
  status: 'RUNNING' | 'COMPLETED' | 'CANCELLED';
  instanceType: string; // 'plus' | 'standard'
  startedAt: number;
  completedAt: number | null;
}

// 内存中的活跃测试会话 — 挂到 globalThis 上防止 HMR 重载时丢失
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const _global = globalThis as any;
if (!_global.__testSessions) {
  _global.__testSessions = new Map<string, TestSession>();
}
if (!_global.__testPollingTimers) {
  _global.__testPollingTimers = new Map<string, NodeJS.Timeout>();
}
const activeSessions: Map<string, TestSession> = _global.__testSessions;
const pollingTimers: Map<string, NodeJS.Timeout> = _global.__testPollingTimers;
const SUBMIT_TIMEOUT_MS = 120000;

/**
 * 获取 API Key：优先从服务端存储读取，回退从 Cookie 读取
 */
function resolveApiKey(request: Request, bodyApiKey?: string): string | null {
  // 1. 优先从服务端文件存储读取
  const storedKey = getStoredApiKey();
  if (storedKey) return storedKey;

  // 2. 回退从请求 body 读取
  if (bodyApiKey) return bodyApiKey;

  // 3. 最后回退从 Cookie 读取
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(/(?:^|;\s*)rh_api_key=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * 从本地目录读取图片并上传到 RunningHub
 * 返回上传后的 fileName，失败时返回 null 并将错误原因写入 errorOut
 */
async function uploadLocalImage(
  apiKey: string,
  directory: string,
  fileName: string,
  errorOut?: { message: string }
): Promise<string | null> {
  const filePath = join(process.cwd(), directory, fileName);
  try {
    const fileBuffer = readFileSync(filePath);
    const ext = fileName.substring(fileName.lastIndexOf('.')).toLowerCase();
    const contentTypeMap: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.bmp': 'image/bmp',
    };
    const contentType = contentTypeMap[ext] || 'image/png';

    const result = await uploadFile(apiKey, fileBuffer, fileName, contentType);
    if (result.code === 0) {
      return result.data.fileName;
    }
    const errMsg = result.msg || 'Unknown upload error';
    console.error(`Upload failed for ${fileName}:`, errMsg);
    if (errorOut) errorOut.message = errMsg;
    return null;
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'Unknown error';
    console.error(`Error uploading ${fileName}:`, errMsg);
    if (errorOut) errorOut.message = errMsg;
    return null;
  }
}

/**
 * 获取目录中的图片文件列表
 */
function getImageFiles(directory: string): string[] {
  const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);
  const dirPath = join(process.cwd(), directory);
  try {
    const files = readdirSync(dirPath);
    return files.filter((f: string) => {
      const ext = f.substring(f.lastIndexOf('.')).toLowerCase();
      return IMAGE_EXTENSIONS.has(ext);
    });
  } catch {
    return [];
  }
}

/**
 * 随机选择一张图片
 */
function pickRandomImage(images: string[]): string | null {
  if (images.length === 0) return null;
  return images[randomInt(images.length)];
}

/**
 * 构建 nodeInfoList
 */
function buildNodeInfoList(
  workflowConfig: WorkflowConfig,
  characterFileNames: Map<string, string>, // nodeId -> uploaded fileName
  sceneFileNames: Map<string, string>, // nodeId -> uploaded fileName
): Array<{ nodeId: string; fieldName: string; fieldValue: string }> {
  const nodeInfoList: Array<{ nodeId: string; fieldName: string; fieldValue: string }> = [];

  // 角色图节点
  for (const node of workflowConfig.characterNodes) {
    const fileName = characterFileNames.get(node.nodeId);
    if (fileName) {
      nodeInfoList.push({
        nodeId: node.nodeId,
        fieldName: node.fieldName,
        fieldValue: fileName,
      });
    }
  }

  // 场景图节点
  for (const node of workflowConfig.sceneNodes) {
    const fileName = sceneFileNames.get(node.nodeId);
    if (fileName) {
      nodeInfoList.push({
        nodeId: node.nodeId,
        fieldName: node.fieldName,
        fieldValue: fileName,
      });
    }
  }

  // 文本节点
  for (const node of workflowConfig.textNodes) {
    if (node.promptType === 'positive' || node.promptType === 'unknown') {
      nodeInfoList.push({
        nodeId: node.nodeId,
        fieldName: node.fieldName,
        fieldValue: workflowConfig.prompt,
      });
    } else if (node.promptType === 'negative') {
      nodeInfoList.push({
        nodeId: node.nodeId,
        fieldName: node.fieldName,
        fieldValue: '',
      });
    }
  }

  return nodeInfoList;
}

/**
 * 提交单个测试任务（上传图片 + 创建任务）
 */
async function submitSingleTask(
  apiKey: string,
  workflowConfig: WorkflowConfig,
  characterImages: string[],
  sceneImages: string[],
  taskIndex: number,
  sessionId: string,
  instanceType?: string,
): Promise<TestTask> {
  const taskId_local = `${sessionId}_task_${taskIndex}`;

  try {
    // 为每个图片节点上传随机图片（并行上传）
    const characterFileNames = new Map<string, string>();
    const sceneFileNames = new Map<string, string>();
    const firstUploadError: { message: string } = { message: '' };

    // 并行上传角色图
    const charUploadPromises = workflowConfig.characterNodes.map(async (node) => {
      const randomChar = pickRandomImage(characterImages);
      if (randomChar) {
        const uploaded = await uploadLocalImage(apiKey, 'characters', randomChar, firstUploadError);
        if (uploaded) {
          characterFileNames.set(node.nodeId, uploaded);
        }
      }
    });

    // 并行上传场景图
    const sceneUploadPromises = workflowConfig.sceneNodes.map(async (node) => {
      const randomScene = pickRandomImage(sceneImages);
      if (randomScene) {
        const uploaded = await uploadLocalImage(apiKey, 'scenes', randomScene, firstUploadError);
        if (uploaded) {
          sceneFileNames.set(node.nodeId, uploaded);
        }
      }
    });

    await Promise.all([...charUploadPromises, ...sceneUploadPromises]);

    // 检查必须的图片是否全部上传成功
    const missingCharNodes = workflowConfig.characterNodes.filter(
      node => !characterFileNames.has(node.nodeId)
    );
    const missingSceneNodes = workflowConfig.sceneNodes.filter(
      node => !sceneFileNames.has(node.nodeId)
    );

    if (missingCharNodes.length > 0 || missingSceneNodes.length > 0) {
      const missing = [
        ...missingCharNodes.map(n => `角色图节点 ${n.nodeId}`),
        ...missingSceneNodes.map(n => `场景图节点 ${n.nodeId}`),
      ].join(', ');
      // 附加上传失败的根因（如 API Key 无效），帮助用户定位问题
      const rootCause = firstUploadError.message ? ` (${firstUploadError.message})` : '';
      return {
        id: taskId_local,
        taskId: null,
        status: 'FAILED',
        costTime: null,
        error: `图片上传失败，无法提交: ${missing}${rootCause}`,
        submittedAt: Date.now(),
      };
    }

    // 构建 nodeInfoList
    const nodeInfoList = buildNodeInfoList(workflowConfig, characterFileNames, sceneFileNames);

    // 提交任务
    const result = await createTask(apiKey, workflowConfig.workflowId, nodeInfoList, instanceType);

    if (result.code === 0 && result.data?.taskId) {
      return {
        id: taskId_local,
        taskId: result.data.taskId,
        status: (result.data.taskStatus || 'RUNNING') as TaskStatus,
        costTime: null,
        error: null,
        submittedAt: Date.now(),
      };
    } else {
      return {
        id: taskId_local,
        taskId: null,
        status: 'FAILED',
        costTime: null,
        error: `Submit failed: code=${result.code}, msg=${result.msg}`,
        submittedAt: Date.now(),
      };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return {
      id: taskId_local,
      taskId: null,
      status: 'FAILED',
      costTime: null,
      error: message,
      submittedAt: Date.now(),
    };
  }
}

/**
 * 为任务提交增加超时保护，避免单个请求长期挂起拖死整场测试
 */
async function submitSingleTaskWithTimeout(
  apiKey: string,
  workflowConfig: WorkflowConfig,
  characterImages: string[],
  sceneImages: string[],
  taskIndex: number,
  sessionId: string,
  instanceType?: string,
): Promise<TestTask> {
  const timeoutTask: Promise<TestTask> = new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        id: `${sessionId}_task_${taskIndex}`,
        taskId: null,
        status: 'FAILED',
        costTime: null,
        error: `Submission timeout after ${Math.floor(SUBMIT_TIMEOUT_MS / 1000)}s`,
        submittedAt: Date.now(),
      });
    }, SUBMIT_TIMEOUT_MS);
  });

  return Promise.race([
    submitSingleTask(apiKey, workflowConfig, characterImages, sceneImages, taskIndex, sessionId, instanceType),
    timeoutTask,
  ]);
}

/**
 * 启动测试
 */
export async function startTest(
  request: Request,
  workflowConfigId: string,
  taskCount: number,
  bodyApiKey?: string,
  instanceType?: string,
): Promise<{ sessionId: string } | { error: string }> {
  // 从服务端存储 / Cookie / body 获取 API Key
  const apiKey = resolveApiKey(request, bodyApiKey);
  if (!apiKey) {
    return { error: 'API Key 未找到，请先在设置页面配置 API Key' };
  }

  const workflowConfig = getWorkflowById(workflowConfigId);
  if (!workflowConfig) {
    return { error: 'Workflow config not found' };
  }

  // 验证 API Key 有效性：用 getWorkflowJson 做轻量验证
  try {
    const verifyResult = await getWorkflowJson(apiKey, workflowConfig.workflowId);
    if (verifyResult.code !== 0) {
      return { error: `API Key 验证失败: ${verifyResult.msg || '无效的 API Key'}，请在设置页面重新配置` };
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return { error: `API Key 验证请求失败: ${msg}，请检查网络连接` };
  }

  const characterImages = getImageFiles('characters');
  const sceneImages = getImageFiles('scenes');

  // 验证图片可用性
  if (workflowConfig.characterNodes.length > 0 && characterImages.length === 0) {
    return { error: 'No character images found in characters/ directory' };
  }
  if (workflowConfig.sceneNodes.length > 0 && sceneImages.length === 0) {
    return { error: 'No scene images found in scenes/ directory' };
  }

  // 清理过期会话
  cleanupSessions();

  const sessionId = `test_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

  // 先创建 session 占位，任务状态为 PENDING
  const tasks: TestTask[] = Array.from({ length: taskCount }, (_, i) => ({
    id: `${sessionId}_task_${i}`,
    taskId: null,
    status: 'PENDING' as TaskStatus,
    costTime: null,
    error: null,
    submittedAt: Date.now(),
  }));

  const session: TestSession = {
    id: sessionId,
    workflowConfig,
    totalTasks: taskCount,
    tasks,
    status: 'RUNNING',
    instanceType: instanceType || 'standard',
    startedAt: Date.now(),
    completedAt: null,
  };

  activeSessions.set(sessionId, session);
  startPolling(sessionId, apiKey);

  // 并行提交所有任务；每个任务独立落盘，避免 Promise.all 被单点卡死
  const submitPromises = Array.from({ length: taskCount }, (_, i) =>
    submitSingleTaskWithTimeout(
      apiKey,
      workflowConfig,
      characterImages,
      sceneImages,
      i,
      sessionId,
      instanceType
    ).then((taskResult) => {
      if (session.status !== 'RUNNING') return;
      session.tasks[i] = taskResult;
    }).catch(() => {
      if (session.status !== 'RUNNING') return;
      session.tasks[i] = {
        id: `${sessionId}_task_${i}`,
        taskId: null,
        status: 'FAILED',
        costTime: null,
        error: 'Submission error',
        submittedAt: Date.now(),
      };
    })
  );

  void Promise.allSettled(submitPromises);

  return { sessionId };
}

/**
 * 轮询任务状态
 */
function startPolling(sessionId: string, apiKey: string): void {
  if (pollingTimers.has(sessionId)) return;

  const scheduleNextPoll = () => {
    const timer = setTimeout(() => {
      void pollOnce();
    }, 3000);
    pollingTimers.set(sessionId, timer);
  };

  const pollOnce = async () => {
    const session = activeSessions.get(sessionId);
    if (!session || session.status !== 'RUNNING') {
      pollingTimers.delete(sessionId);
      return;
    }

    // 找出还在运行或排队的任务
    const activeTasks = session.tasks.filter(
      t => t.status === 'RUNNING' || t.status === 'QUEUED' || t.status === 'PENDING'
    );

    if (activeTasks.length === 0) {
      // 所有任务完成
      session.status = 'COMPLETED';
      session.completedAt = Date.now();
      pollingTimers.delete(sessionId);
      return;
    }

    // 并行查询所有活跃任务的状态
    const statusPromises = activeTasks
      .filter(t => t.taskId)
      .map(async (task) => {
        try {
          const statusResult = await queryTaskStatus(apiKey, task.taskId!);
          return { task, statusResult };
        } catch {
          return { task, statusResult: null };
        }
      });

    const results = await Promise.all(statusPromises);

    for (const { task, statusResult } of results) {
      if (!statusResult) continue;

      if (statusResult.status === 'SUCCESS') {
        task.status = 'SUCCESS';
        // 查询 V1 outputs 获取 taskCostTime
        try {
          const outputsResult = await queryTaskOutputs(apiKey, task.taskId!);
          if (outputsResult.code === 0 && outputsResult.data?.length > 0) {
            // taskCostTime 单位是秒，确保为有效数字
            const rawCostTime = outputsResult.data[0].taskCostTime;
            const costTime = typeof rawCostTime === 'number' ? rawCostTime : Number(rawCostTime);
            if (costTime > 0 && Number.isFinite(costTime)) {
              task.costTime = costTime;
            }
          }
        } catch {
          // 忽略查询错误
        }
      } else if (statusResult.status === 'FAILED') {
        task.status = 'FAILED';
        task.error = statusResult.errorMessage || 'Task failed on server';
      } else if (statusResult.status === 'CREATE') {
        // RunningHub CREATE 状态表示任务已创建但尚未开始运行，映射为 PENDING
        task.status = 'PENDING';
      } else {
        task.status = statusResult.status as TaskStatus;
      }
    }
    const latestSession = activeSessions.get(sessionId);
    if (latestSession?.status === 'RUNNING') {
      scheduleNextPoll();
    } else {
      pollingTimers.delete(sessionId);
    }
  };

  void pollOnce();
}

/**
 * 获取测试状态
 */
export function getTestStatus(sessionId: string): TestSession | null {
  return activeSessions.get(sessionId) || null;
}

/**
 * 取消测试
 */
export async function cancelTest(
  request: Request,
  sessionId: string,
  bodyApiKey?: string,
): Promise<{ success: boolean } | { error: string }> {
  const session = activeSessions.get(sessionId);
  if (!session) {
    return { error: 'Session not found' };
  }

  if (session.status !== 'RUNNING') {
    return { error: 'Session is not running' };
  }

  // 从服务端存储 / Cookie / body 获取 API Key
  const apiKey = resolveApiKey(request, bodyApiKey);
  if (!apiKey) {
    return { error: 'API Key not found' };
  }

  // 立即将 session 标记为 CANCELLED，防止 Promise.all(submitPromises).then 回调
  // 在 await 让出事件循环时启动新的轮询
  session.status = 'CANCELLED';
  session.completedAt = Date.now();

  // 停止轮询
  const timer = pollingTimers.get(sessionId);
  if (timer) {
    clearInterval(timer);
    pollingTimers.delete(sessionId);
  }

  // 取消所有运行中的任务
  const runningTasks = session.tasks.filter(
    t => (t.status === 'RUNNING' || t.status === 'QUEUED' || t.status === 'PENDING') && t.taskId
  );

  await Promise.allSettled(
    runningTasks.map(async (task) => {
      try {
        await cancelTask(apiKey, task.taskId!);
      } catch {
        // 忽略取消失败（任务可能已完成）
      }
      // 无论取消请求是否成功，都标记为 CANCELLED（用户意图是取消测试）
      task.status = 'CANCELLED';
    })
  );

  // 标记所有 PENDING 任务为 CANCELLED
  session.tasks
    .filter(t => t.status === 'PENDING' || t.status === 'RUNNING' || t.status === 'QUEUED')
    .forEach(t => { t.status = 'CANCELLED'; });

  return { success: true };
}

/**
 * 清理过期的测试会话（保留最近1小时）
 */
export function cleanupSessions(): void {
  const oneHourAgo = Date.now() - 3600000;
  for (const [id, session] of activeSessions) {
    // 清理已完成的过期会话
    if (session.completedAt && session.completedAt < oneHourAgo) {
      activeSessions.delete(id);
    }
    // 清理卡住的 RUNNING 会话（启动超过1小时仍未完成）
    if (!session.completedAt && session.startedAt < oneHourAgo) {
      const timer = pollingTimers.get(id);
      if (timer) {
        clearInterval(timer);
        pollingTimers.delete(id);
      }
      session.status = 'COMPLETED';
      session.completedAt = Date.now();
      activeSessions.delete(id);
    }
  }
}
