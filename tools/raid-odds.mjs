import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function chanceOfRaid(total, local, daily) {
  if (![total, local, daily].every(Number.isInteger) || local < 0 || daily < 0 || local > total || daily > total) {
    throw new Error(`레이드 지점·추첨 개수 오류: N=${total}, m=${local}, k=${daily}`);
  }
  if (daily > total - local) return 1;
  let miss = 1;
  for (let draw = 0; draw < daily; draw++) miss *= (total - local - draw) / (total - draw);
  return 1 - miss;
}

export async function fetchRaidSource(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

export function writeRaidSource(dir, file, text, metadata) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, file), text);
  writeFileSync(resolve(dir, 'source.json'), JSON.stringify({ ...metadata, files: [file], sha256: { [file]: sha256(text) } }, null, 2) + '\n');
}

export function readRaidSource(dir, file) {
  const metadata = JSON.parse(readFileSync(resolve(dir, 'source.json'), 'utf8'));
  const text = readFileSync(resolve(dir, file), 'utf8').replace(/\r\n/g, '\n');
  if (sha256(text) !== metadata.sha256[file]) throw new Error(`레이드 확률 원본 체크섬 불일치: ${file}`);
  return text;
}
