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
  ['src', 'types', 'blog.ts'],
  ['src', 'seeds', 'blogSeeds.ts'],
  ['src', 'services', 'blogStore.ts'],
  ['src', 'utils', 'sanitizeBlog.ts'],
  ['tests', 'blogStore.test.mjs'],
  ['src', 'utils', 'couponPricing.ts'],
  ['src', 'seeds', 'couponSeeds.ts'],
  ['src', 'services', 'couponStore.ts'],
  ['tests', 'couponPricing.test.mjs'],
];

for (const parts of files) {
  const destination = path.join(customer, ...parts);
  await mkdir(path.dirname(destination), { recursive: true });
  await copyFile(path.join(root, ...parts), destination);
  console.log(`Copied ${parts.join(path.sep)}`);
}
