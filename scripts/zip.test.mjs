import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { makeZip, crc32 } from './zip.mjs';

// Minimal reader: walk the central directory and unpack every entry
function readZip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26);
    const raw = buf.subarray(start, start + size);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    assert.equal(crc32(data), crc, `crc of ${name}`);
    out[name] = data.toString('utf8');
    p += 46 + nameLen;
  }
  return out;
}

test('crc32 matches the standard check value', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
});

test('makeZip round-trips files, folders and UTF-8 names', () => {
  const files = [
    { name: 'manifest.json', data: Buffer.from('{"manifest_version":3}'.repeat(20)) },
    { name: 'icons/16.png', data: Buffer.from([1, 2, 3]) },
    { name: 'naïve.txt', data: Buffer.from('café') },
  ];
  const zip = makeZip(files);
  assert.deepEqual(readZip(zip), Object.fromEntries(files.map((f) => [f.name, f.data.toString('utf8')])));
  assert.deepEqual(makeZip(files), zip, 'builds are reproducible');
});
