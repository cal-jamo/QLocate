import fs from 'node:fs/promises';
import path from 'node:path';
import type { IFileSystem } from './interfaces.js';

export class NodeFileSystem implements IFileSystem {
  async readFile(filePath: string): Promise<string> {
    return fs.readFile(filePath, 'utf-8');
  }

  async writeFile(filePath: string, content: string): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, content, 'utf-8');
  }

  async glob(pattern: string, cwd: string): Promise<string[]> {
    const { glob: nodeGlob } = await import('node:fs');
    return new Promise((resolve, reject) => {
      nodeGlob(pattern, { cwd }, (err, matches) => {
        if (err) reject(err);
        else resolve(matches);
      });
    });
  }
}
