import { NextResponse } from 'next/server';
import { readdirSync, statSync } from 'fs';
import { join } from 'path';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);

function listImages(directory: string): string[] {
  const dirPath = join(process.cwd(), directory);
  try {
    if (!statSync(dirPath).isDirectory()) return [];
    const files = readdirSync(dirPath);
    return files.filter(f => {
      const ext = f.substring(f.lastIndexOf('.')).toLowerCase();
      return IMAGE_EXTENSIONS.has(ext);
    });
  } catch {
    return [];
  }
}

export async function GET() {
  const characters = listImages('characters');
  const scenes = listImages('scenes');
  return NextResponse.json({ characters, scenes });
}
