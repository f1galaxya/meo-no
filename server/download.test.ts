import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type http from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createServerApp } from './index.ts';

function listenEphemeral(server: http.Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve(typeof addr === 'object' && addr ? addr.port : 0);
    });
  });
}

describe('PC installer download endpoints', () => {
  const tempDirs: string[] = [];
  const servers: http.Server[] = [];

  afterEach(async () => {
    delete process.env.PC_DOWNLOAD_URL;
    for (const srv of servers.splice(0)) {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('reports unavailable and returns 404 when no installer exists', async () => {
    const releaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meono-rel-empty-'));
    tempDirs.push(releaseDir);

    const { server } = createServerApp({ releaseDir, githubRepo: null });
    servers.push(server);
    const port = await listenEphemeral(server);

    const infoRes = await fetch(`http://127.0.0.1:${port}/api/download/pc/info`);
    expect(infoRes.status).toBe(200);
    const info = (await infoRes.json()) as Record<string, unknown>;
    expect(info.available).toBe(false);
    expect(info.downloadUrl).toBeNull();

    const dlRes = await fetch(`http://127.0.0.1:${port}/api/download/pc`);
    expect(dlRes.status).toBe(404);
  });

  it('streams installer metadata and binary when Setup exe is present', async () => {
    const releaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meono-rel-exe-'));
    tempDirs.push(releaseDir);

    const exePath = path.join(releaseDir, 'Meo-No-Vo-Lam-Setup.exe');
    fs.writeFileSync(exePath, Buffer.from('MZ-dummy-installer-payload'));
    fs.writeFileSync(path.join(releaseDir, 'Uninstall Meo No.exe'), Buffer.from('ignore'));

    const { server } = createServerApp({ releaseDir });
    servers.push(server);
    const port = await listenEphemeral(server);

    const infoRes = await fetch(`http://127.0.0.1:${port}/api/download/pc/info`);
    expect(infoRes.status).toBe(200);
    const info = (await infoRes.json()) as Record<string, unknown>;
    expect(info).toMatchObject({
      available: true,
      filename: 'Meo-No-Vo-Lam-Setup.exe',
      downloadUrl: '/api/download/pc',
    });
    expect(info.sizeBytes).toBe(26);

    const dlRes = await fetch(`http://127.0.0.1:${port}/api/download/pc`);
    expect(dlRes.status).toBe(200);
    const bytes = Buffer.from(await dlRes.arrayBuffer());
    expect(bytes.toString()).toBe('MZ-dummy-installer-payload');
  });

  it('redirects to PC_DOWNLOAD_URL when configured', async () => {
    const releaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meono-rel-env-'));
    tempDirs.push(releaseDir);
    process.env.PC_DOWNLOAD_URL = 'https://example.com/Meo-No-Vo-Lam-Setup.exe';

    const { server } = createServerApp({ releaseDir });
    servers.push(server);
    const port = await listenEphemeral(server);

    const infoRes = await fetch(`http://127.0.0.1:${port}/api/download/pc/info`);
    const info = (await infoRes.json()) as Record<string, unknown>;
    expect(info.available).toBe(true);
    expect(info.downloadUrl).toBe('/api/download/pc');

    const dlRes = await fetch(`http://127.0.0.1:${port}/api/download/pc`, {
      redirect: 'manual',
    });
    expect(dlRes.status).toBe(302);
    expect(dlRes.headers.get('location')).toBe('https://example.com/Meo-No-Vo-Lam-Setup.exe');
  });

  it('resolves installer from GitHub latest.yml CDN without needing API', async () => {
    const releaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meono-rel-yml-'));
    tempDirs.push(releaseDir);

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/releases/latest/download/latest.yml')) {
        return new Response(
          [
            'version: 0.1.0',
            'files:',
            '  - url: Meo-No-Vo-Lam-Setup.exe',
            '    size: 243952334',
            'path: Meo-No-Vo-Lam-Setup.exe',
          ].join('\n'),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const { server } = createServerApp({
      releaseDir,
      githubRepo: 'f1galaxya/meo-no',
      fetchImpl: mockFetch,
    });
    servers.push(server);
    const port = await listenEphemeral(server);

    const infoRes = await fetch(`http://127.0.0.1:${port}/api/download/pc/info`);
    expect(infoRes.status).toBe(200);
    const info = (await infoRes.json()) as Record<string, unknown>;
    expect(info).toMatchObject({
      available: true,
      filename: 'Meo-No-Vo-Lam-Setup.exe',
      sizeBytes: 243952334,
      version: '0.1.0',
      downloadUrl: '/api/download/pc',
    });

    const dlRes = await fetch(`http://127.0.0.1:${port}/api/download/pc`, {
      redirect: 'manual',
    });
    expect(dlRes.status).toBe(302);
    expect(dlRes.headers.get('location')).toBe(
      'https://github.com/f1galaxya/meo-no/releases/latest/download/Meo-No-Vo-Lam-Setup.exe',
    );
  });

  it('falls back to GitHub latest release API when latest.yml is missing', async () => {
    const releaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meono-rel-gh-'));
    tempDirs.push(releaseDir);

    const assetUrl =
      'https://github.com/f1galaxya/meo-no/releases/download/v0.2.0/Meo-No-Vo-Lam-Setup.exe';
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/latest.yml')) {
        return new Response('Not Found', { status: 404 });
      }
      return new Response(
        JSON.stringify({
          tag_name: 'v0.2.0',
          assets: [
            {
              name: 'Meo-No-Vo-Lam-Setup.exe',
              size: 247242418,
              browser_download_url: assetUrl,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const { server } = createServerApp({
      releaseDir,
      githubRepo: 'f1galaxya/meo-no',
      fetchImpl: mockFetch,
    });
    servers.push(server);
    const port = await listenEphemeral(server);

    const infoRes = await fetch(`http://127.0.0.1:${port}/api/download/pc/info`);
    expect(infoRes.status).toBe(200);
    const info = (await infoRes.json()) as Record<string, unknown>;
    expect(info).toMatchObject({
      available: true,
      filename: 'Meo-No-Vo-Lam-Setup.exe',
      sizeBytes: 247242418,
      version: '0.2.0',
      downloadUrl: '/api/download/pc',
    });

    const dlRes = await fetch(`http://127.0.0.1:${port}/api/download/pc`, {
      redirect: 'manual',
    });
    expect(dlRes.status).toBe(302);
    expect(dlRes.headers.get('location')).toBe(assetUrl);
  });
});
