import type { Finding, PatchedFile, RepoTarget, ScanResult } from './types.js';

export interface IAuditor {
  scan(repoPath: string): Promise<ScanResult>;
}

export interface IUpgrader {
  upgrade(findings: Finding[]): Promise<PatchedFile[]>;
}

export interface IPRGenerator {
  createPR(patches: PatchedFile[], repo: RepoTarget): Promise<string>;
}

export interface ILLMProvider {
  readonly name: string;
  complete(systemPrompt: string, userPrompt: string): Promise<string>;
}

export interface IFileSystem {
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  glob(pattern: string, cwd: string): Promise<string[]>;
}
