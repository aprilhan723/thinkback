import assert from 'node:assert/strict';
import test from 'node:test';
import { access, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('manifest is installable, local, and points to a real icon', async () => {
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'ThinkBack');
  assert.equal(manifest.display, 'standalone');
  assert.match(manifest.start_url, /^\.\//);
  assert.ok(manifest.icons.length >= 1);
  for (const icon of manifest.icons) {
    assert.doesNotMatch(icon.src, /^https?:/);
    await access(resolve(root, icon.src));
  }
});

test('service worker precaches every declared shell file and excludes user-record stores', async () => {
  const source = await readFile(resolve(root, 'service-worker.js'), 'utf8');
  assert.match(source, /thinkback-shell-v0\.2\.1/);
  const shellMatch = source.match(/const SHELL_URLS = (\[[\s\S]*?\]);/);
  assert.ok(shellMatch);
  const shellUrls = JSON.parse(shellMatch[1]);
  for (const url of shellUrls.filter((entry) => entry !== './')) await access(resolve(root, url.replace(/^\.\//, '')));
  assert.doesNotMatch(source, /decision-learning-db|indexedDB|localStorage|decisionSnapshots|decisionReviews|sendBeacon|WebSocket|XMLHttpRequest/);
  assert.doesNotMatch(source, /https?:\/\//);
  assert.match(source, /request\.mode === "navigate"/);
});

test('hosted deployment is reproducible and sends the required privacy and security headers', async () => {
  const vercel = JSON.parse(await readFile(resolve(root, 'vercel.json'), 'utf8'));
  assert.equal(vercel.buildCommand, 'pnpm run build:site');
  assert.equal(vercel.outputDirectory, 'site');

  const catchAll = vercel.headers.find(({ source }) => source === '/(.*)');
  assert.ok(catchAll);
  const headers = new Map(catchAll.headers.map(({ key, value }) => [key.toLowerCase(), value]));
  assert.match(headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(headers.get('referrer-policy'), 'no-referrer');
  assert.match(headers.get('permissions-policy'), /camera=\(\)/);
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headers.get('x-frame-options'), 'DENY');
  assert.equal(headers.get('cache-control'), 'public, max-age=0, must-revalidate');
});
