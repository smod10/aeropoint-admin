import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const customer = path.resolve(root, '..', 'aeropoint-express');
const files = [
  ['src', 'seeds', 'dealSeeds.ts'],
  ['src', 'seeds', 'seedStorage.ts'],
  ['tests', 'dealSeeds.test.mjs'],
  ['public', 'images', 'deal-placeholder.svg'],
];

for (const parts of files) {
  const destination = path.join(customer, ...parts);
  await mkdir(path.dirname(destination), { recursive: true });
  await copyFile(path.join(root, ...parts), destination);
  console.log(`Copied ${parts.join(path.sep)}`);
}
