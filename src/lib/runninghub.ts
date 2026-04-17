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
  message: string;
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

/**
 * 发起 ComfyUI 任务（高级模式，带 nodeInfoList）
 */
export async function createTask(
  apiKey: string,
  workflowId: string,
  nodeInfoList: NodeInfo[]
): Promise<TaskCreateResponse> {
  const res = await fetch(`${RUNNINGHUB_BASE}/task/openapi/create`, {
    method: 'POST',
    headers: {
      'Host': 'www.runninghub.cn',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      apiKey,
      workflowId,
      nodeInfoList,
      instanceType: 'Plus',
    }),
  });
  return res.json();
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
  return res.json();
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
  return res.json();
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
  return res.json();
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
  return res.json();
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
  return res.json();
}
