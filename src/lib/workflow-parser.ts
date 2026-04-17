/**
 * 工作流节点解析器
 * 从 RunningHub API 格式 JSON 中解析出输入/输出/文本节点
 */

export interface ParsedNode {
  nodeId: string;
  classType: string;
  title: string;
  fields: Array<{
    fieldName: string;
    fieldValue: string;
    isConnected: boolean; // fieldValue 是连线 (数组) 则为 true
  }>;
}

export interface ImageNode extends ParsedNode {
  imageFieldName: string; // LoadImage 固定为 "image"
}

export interface TextNode extends ParsedNode {
  promptType: 'positive' | 'negative' | 'unknown';
  textFieldName: string; // CLIPTextEncode 固定为 "text"
}

export interface ParsedWorkflow {
  imageNodes: ImageNode[];
  textNodes: TextNode[];
  allNodes: ParsedNode[];
}

/**
 * 判断 fieldValue 是否为连线（数组形式如 ["6", 0]）
 */
function isConnection(value: unknown): boolean {
  return Array.isArray(value);
}

/**
 * 解析工作流 API JSON，提取各类节点
 */
export function parseWorkflowJson(jsonStr: string): ParsedWorkflow {
  const workflow: Record<string, {
    class_type: string;
    inputs: Record<string, unknown>;
    _meta?: { title: string };
  }> = JSON.parse(jsonStr);

  const allNodes: ParsedNode[] = [];
  const imageNodes: ImageNode[] = [];
  const textNodes: TextNode[] = [];

  // 先收集所有节点信息
  for (const [nodeId, nodeContent] of Object.entries(workflow)) {
    const fields: ParsedNode['fields'] = [];
    for (const [fieldName, fieldValue] of Object.entries(nodeContent.inputs)) {
      fields.push({
        fieldName,
        fieldValue: typeof fieldValue === 'object' ? JSON.stringify(fieldValue) : String(fieldValue),
        isConnected: isConnection(fieldValue),
      });
    }

    const parsedNode: ParsedNode = {
      nodeId,
      classType: nodeContent.class_type,
      title: nodeContent._meta?.title || nodeContent.class_type,
      fields,
    };
    allNodes.push(parsedNode);

    // 识别 LoadImage 类型节点
    if (nodeContent.class_type === 'LoadImage') {
      const imageField = fields.find(f => f.fieldName === 'image');
      if (imageField) {
        imageNodes.push({
          ...parsedNode,
          imageFieldName: 'image',
        });
      }
    }

    // 识别 CLIPTextEncode 类型节点
    if (nodeContent.class_type === 'CLIPTextEncode') {
      const textField = fields.find(f => f.fieldName === 'text');
      if (textField) {
        textNodes.push({
          ...parsedNode,
          promptType: 'unknown', // 后续通过连接分析确定
          textFieldName: 'text',
        });
      }
    }
  }

  // 分析连接关系，判断正向/负向提示词
  // 在 KSampler / KSamplerAdvanced / SamplerCustom 等节点中，
  // positive 输入连的 CLIPTextEncode 是正向，negative 是负向
  const positiveNodeIds = new Set<string>();
  const negativeNodeIds = new Set<string>();

  for (const [, nodeContent] of Object.entries(workflow)) {
    const inputs = nodeContent.inputs;
    // 检查 positive 输入
    if ('positive' in inputs && isConnection(inputs.positive)) {
      const conn = inputs.positive as [string, number];
      positiveNodeIds.add(conn[0]);
    }
    // 检查 negative 输入
    if ('negative' in inputs && isConnection(inputs.negative)) {
      const conn = inputs.negative as [string, number];
      negativeNodeIds.add(conn[0]);
    }
  }

  // 更新 textNodes 的 promptType
  for (const textNode of textNodes) {
    if (positiveNodeIds.has(textNode.nodeId)) {
      textNode.promptType = 'positive';
    } else if (negativeNodeIds.has(textNode.nodeId)) {
      textNode.promptType = 'negative';
    }
  }

  return { imageNodes, textNodes, allNodes };
}
