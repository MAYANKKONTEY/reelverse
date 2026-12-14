// Checks the extension and packs it into dist/konteycaty-extension-v<version>.zip
//   node scripts/build-extension.mjs
//   node scripts/build-extension.mjs --copy-to public   also writes public/konteycaty-extension.zip
//                                                       (the website serves it as its download)
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeZip } from './zip.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const extDir = join(root, 'extension');
const manifest = JSON.parse(readFileSync(join(extDir, 'manifest.json'), 'utf8'));

// Every file the manifest points at must exist
const referenced = [
  ...Object.values(manifest.icons || {}),
  ...Object.values(manifest.action?.default_icon || {}),
  manifest.action?.default_popup,
  manifest.background?.service_worker,
  ...(manifest.content_scripts || []).flatMap((c) => [...(c.js || []), ...(c.css || [])]),
].filter(Boolean);
const missing = referenced.filter((f) => !existsSync(join(extDir, f)));
if (missing.length) {
  console.error('Missing files referenced by manifest.json:', missing.join(', '));
  process.exit(1);
}
if (manifest.manifest_version !== 3) {
  console.error('Expected manifest_version 3');
  process.exit(1);
}

const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const files = walk(extDir)
  .filter((p) => !/(^|[\\/])(\.DS_Store|Thumbs\.db|\..*\.swp)$/.test(p))
  .sort()
  .map((p) => ({ name: relative(extDir, p).split('\\').join('/'), data: readFileSync(p) }));

const out = join(root, 'dist', `konteycaty-extension-v${manifest.version}.zip`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, makeZip(files));
console.log(`Built ${relative(root, out)} (${files.length} files, ${(statSync(out).size / 1024).toFixed(1)} KB)`);

const i = process.argv.indexOf('--copy-to');
if (i > 0) {
  const dir = process.argv[i + 1];
  if (!dir) { console.error('--copy-to needs a folder'); process.exit(1); }
  mkdirSync(dir, { recursive: true });
  copyFileSync(out, join(dir, 'konteycaty-extension.zip'));
  console.log(`Copied to ${join(dir, 'konteycaty-extension.zip')}`);
}
