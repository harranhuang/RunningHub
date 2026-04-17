/**
 * API Key 服务端存储
 * 使用 JSON 文件持久化到磁盘，避免依赖浏览器 Cookie
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from 'fs';
import { join } from 'path';

const DATA_DIR = join(process.cwd(), 'data');
const APIKEY_FILE = join(DATA_DIR, 'apikey.json');

function ensureDataDir(): void {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
}

/**
 * 保存 API Key
 */
export function saveApiKey(apiKey: string): void {
  ensureDataDir();
  writeFileSync(APIKEY_FILE, JSON.stringify({ apiKey, savedAt: new Date().toISOString() }, null, 2), 'utf-8');
}

/**
 * 读取 API Key，不存在则返回 null
 */
export function getApiKey(): string | null {
  if (!existsSync(APIKEY_FILE)) return null;
  try {
    const content = readFileSync(APIKEY_FILE, 'utf-8');
    const data = JSON.parse(content);
    return data.apiKey || null;
  } catch {
    return null;
  }
}

/**
 * 删除 API Key
 */
export function deleteApiKey(): boolean {
  if (!existsSync(APIKEY_FILE)) return false;
  try {
    unlinkSync(APIKEY_FILE);
    return true;
  } catch {
    return false;
  }
}
