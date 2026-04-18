/**
 * RunningHub API 客户端封装
 */

const RUNNINGHUB_BASE = 'https://www.runninghub.cn';

export interface NodeInfo {
  nodeId: string;
  fieldName: string;
  fieldValue: string;
}

export interface TaskCreateResponse {
  code: number;
  msg: string;
  data: {
    taskId: string;
    taskStatus: string;
    clientId: string;
    promptTips: string;
    netWssUrl: string | null;
  };
}

export interface TaskOutputItem {
  fileUrl: string;
  fileType: string;
  taskCostTime: number;
  nodeId: string;
}

export interface TaskOutputsResponse {
  code: number;
  msg: string;
  data: TaskOutputItem[];
}

export interface TaskQueryV2Response {
  taskId: string;
  status: 'CREATE' | 'SUCCESS' | 'FAILED' | 'RUNNING' | 'QUEUED';
  errorCode: string;
  errorMessage: string;
  results: Array<{
    url: string;
    outputType: string;
  }>;
  clientId: string;
  promptTips: string;
}

export interface UploadResponse {
  code: number;
  msg: string;
  data: {
    type: string;
    download_url: string;
    fileName: string;
    size: string;
  };
}

export interface WorkflowJsonResponse {
  code: number;
  msg: string;
  data: {
    prompt: string;
  };
}

class RunningHubApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'RunningHubApiError';
    this.status = status;
  }
}

/**
 * 安全解析 JSON 响应，非 2xx 状态码抛出错误
 */
async function safeJsonFetch<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new RunningHubApiError(
      `RunningHub API 请求失败: HTTP ${res.status} ${res.statusText}`,
      res.status
    );
  }
  try {
    return await res.json() as T;
  } catch {
    throw new RunningHubApiError(
      `RunningHub API 返回非 JSON 响应: HTTP ${res.status}`,
      res.status
    );
  }
}

/**
 * 发起 ComfyUI 任务（高级模式，带 nodeInfoList）
 */
export async function createTask(
  apiKey: string,
  workflowId: string,
  nodeInfoList: NodeInfo[],
  instanceType?: string
): Promise<TaskCreateResponse> {
  const body: Record<string, unknown> = {
    apiKey,
    workflowId,
    nodeInfoList,
  };
  // 仅当指定了 instanceType 时才传入（如 "plus" 表示 48G 显存）
  // 不传则默认使用 Standard 模式（24G 显存）
  if (instanceType) {
    body.instanceType = instanceType;
  }
  const res = await fetch(`${RUNNINGHUB_BASE}/task/openapi/create`, {
    method: 'POST',
    headers: {
      'Host': 'www.runninghub.cn',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return safeJsonFetch<TaskCreateResponse>(res);
}

/**
 * 查询任务状态 V2
 */
export async function queryTaskStatus(
  apiKey: string,
  taskId: string
): Promise<TaskQueryV2Response> {
  const res = await fetch(`${RUNNINGHUB_BASE}/openapi/v2/query`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ taskId }),
  });
  return safeJsonFetch<TaskQueryV2Response>(res);
}

/**
 * 查询任务结果 V1（含 taskCostTime）
 */
export async function queryTaskOutputs(
  apiKey: string,
  taskId: string
): Promise<TaskOutputsResponse> {
  const res = await fetch(`${RUNNINGHUB_BASE}/task/openapi/outputs`, {
    method: 'POST',
    headers: {
      'Host': 'www.runninghub.cn',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      apiKey,
      taskId,
    }),
  });
  return safeJsonFetch<TaskOutputsResponse>(res);
}

/**
 * 上传文件 V2
 */
export async function uploadFile(
  apiKey: string,
  fileBuffer: Buffer,
  fileName: string,
  contentType: string
): Promise<UploadResponse> {
  const formData = new FormData();
  const arrayBuffer: ArrayBuffer = new ArrayBuffer(fileBuffer.byteLength);
  new Uint8Array(arrayBuffer).set(fileBuffer);
  const blob = new Blob([arrayBuffer], { type: contentType });
  formData.append('file', blob, fileName);

  const res = await fetch(`${RUNNINGHUB_BASE}/openapi/v2/media/upload/binary`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
    },
    body: formData,
  });
  return safeJsonFetch<UploadResponse>(res);
}

/**
 * 取消任务
 */
export async function cancelTask(
  apiKey: string,
  taskId: string
): Promise<{ code: number; msg: string; data: null }> {
  const res = await fetch(`${RUNNINGHUB_BASE}/task/openapi/cancel`, {
    method: 'POST',
    headers: {
      'Host': 'www.runninghub.cn',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      apiKey,
      taskId,
    }),
  });
  return safeJsonFetch<{ code: number; msg: string; data: null }>(res);
}

/**
 * 获取工作流 API 格式 JSON
 */
export async function getWorkflowJson(
  apiKey: string,
  workflowId: string
): Promise<WorkflowJsonResponse> {
  const res = await fetch(`${RUNNINGHUB_BASE}/api/openapi/getJsonApiFormat`, {
    method: 'POST',
    headers: {
      'Host': 'www.runninghub.cn',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      apiKey,
      workflowId,
    }),
  });
  return safeJsonFetch<WorkflowJsonResponse>(res);
}
