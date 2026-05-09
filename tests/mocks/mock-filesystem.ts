import type { IFileSystem } from '../../src/core/interfaces.js';
import { minimatch } from 'minimatch';

export class MockFileSystem implements IFileSystem {
  private files: Map<string, string> = new Map();

  addFile(path: string, content: string): this {
    this.files.set(path, content);
    return this;
  }

  async readFile(path: string): Promise<string> {
    const content = this.files.get(path);
    if (content === undefined) {
      throw new Error(`ENOENT: no such file: ${path}`);
    }
    return content;
  }

  async writeFile(path: string, content: string): Promise<void> {
    this.files.set(path, content);
  }

  async glob(pattern: string, cwd: string): Promise<string[]> {
    const results: string[] = [];
    for (const filePath of this.files.keys()) {
      if (!filePath.startsWith(cwd)) continue;
      const relative = filePath.slice(cwd.length + 1);
      if (minimatch(relative, pattern)) {
        results.push(relative);
      }
    }
    return results;
  }

  getAll(): Map<string, string> {
    return new Map(this.files);
  }
}
