import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { extract } from 'tar';
import { Octokit } from '@octokit/rest';
import { Logger } from './logger.js';

export async function downloadRepo(
  octokit: Octokit,
  owner: string,
  repo: string,
  logger: Logger,
): Promise<string> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `qlocate-${owner}-${repo}-`));

  logger.info('SYSTEM', `Downloading ${owner}/${repo} to ${tmpDir}...`);

  const { url } = await octokit.repos.downloadTarballArchive({
    owner,
    repo,
    ref: 'HEAD',
  });

  const response = await fetch(url as string);
  if (!response.ok || !response.body) {
    throw new Error(`Failed to download ${owner}/${repo}: ${response.status}`);
  }

  const tarPath = path.join(tmpDir, 'repo.tar.gz');
  const fileStream = createWriteStream(tarPath);
  await pipeline(response.body as any, fileStream);

  await extract({ file: tarPath, cwd: tmpDir, strip: 1 });
  await fs.unlink(tarPath);

  logger.success('SYSTEM', `Downloaded ${owner}/${repo}`);
  return tmpDir;
}

export async function cleanupTmpDir(dirPath: string): Promise<void> {
  if (dirPath.includes(os.tmpdir())) {
    await fs.rm(dirPath, { recursive: true, force: true });
  }
}
