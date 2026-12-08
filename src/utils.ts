import * as core from '@actions/core';
import cp from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';

export function printCommand(command: string) {
  const output = cp.execSync(command).toString();
  core.info(output);
}

/**
 * Verifies a downloaded release asset against the sha256 digest GitHub records
 * for it. Warns and continues when no digest can be obtained; throws only when
 * a digest is available and does not match.
 */
export async function verifyChecksum(
  filePath: string,
  repo: string,
  tag: string,
  assetName: string,
): Promise<void> {
  const expected = await fetchAssetDigest(repo, tag, assetName);
  if (!expected) {
    core.warning(
      `Could not obtain a checksum for ${assetName}; skipping verification`,
    );
    return;
  }

  const actual = await sha256(filePath);
  if (actual !== expected) {
    throw new Error(
      `Checksum mismatch for ${assetName}: expected ${expected}, got ${actual}`,
    );
  }
  core.info(`Checksum verified for ${assetName} (sha256:${actual})`);
}

async function fetchAssetDigest(
  repo: string,
  tag: string,
  assetName: string,
): Promise<string | undefined> {
  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
    };
    const token = process.env.GITHUB_TOKEN;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const url = `https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`;
    const response = await fetch(url, { headers });
    if (!response.ok) {
      core.debug(`Release lookup failed: ${response.status} ${url}`);
      return undefined;
    }
    const release = (await response.json()) as {
      assets?: { name: string; digest?: string | null }[];
    };
    const digest = release.assets?.find((a) => a.name === assetName)?.digest;
    const match = digest?.match(/^sha256:([0-9a-f]{64})$/i);
    return match?.[1].toLowerCase();
  } catch (error: any) {
    core.debug(`Release lookup failed: ${error}`);
    return undefined;
  }
}

function sha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(filePath)
      .on('error', reject)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')));
  });
}
