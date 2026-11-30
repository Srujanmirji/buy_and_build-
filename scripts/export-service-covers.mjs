import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// Export three 4 × 4 sheets of landscape photographs as individual local WebPs.
const sources = process.argv.slice(2);
if (sources.length !== 3)
  throw new Error(
    'Usage: node scripts/export-service-covers.mjs <build-sheet> <home-sheet> <other-sheet>',
  );
const names = [
  'mason',
  'labour',
  'tiler',
  'painter',
  'plumber',
  'carpenter',
  'welder',
  'electrician',
  'ceiling',
  'helper',
  'rebar',
  'concrete',
  'shuttering',
  'excavator',
  'demolition',
  'site-cleaning',
  'bathroom-cleaning',
  'kitchen-cleaning',
  'sofa-cleaning',
  'laundry',
  'dishwashing',
  'mopping',
  'gardener',
  'tank-cleaning',
  'pest-control',
  'cook',
  'caregiver',
  'moving',
  'ac-repair',
  'tv-repair',
  'refrigerator',
  'washing-machine',
  'water-purifier',
  'computer',
  'networking',
  'cctv',
  'florist',
  'photographer',
  'event-lighting',
  'banquet',
  'catering',
  'sound',
  'makeup',
  'taxi',
  'insurance',
  'mechanic',
  'travel',
  'architect',
];
const output = resolve('apps/web/public/images/services');
await mkdir(output, { recursive: true });
let total = 0;
for (const [index, name] of names.entries()) {
  const source = sources[Math.floor(index / 16)];
  const metadata = await sharp(source).metadata();
  if (!metadata.width || !metadata.height) throw new Error('Source has no dimensions');
  const col = index % 4;
  const row = Math.floor((index % 16) / 4);
  const left = Math.round((col * metadata.width) / 4);
  const top = Math.round((row * metadata.height) / 4);
  const right = Math.round(((col + 1) * metadata.width) / 4);
  const bottom = Math.round(((row + 1) * metadata.height) / 4);
  const result = await sharp(source)
    .extract({ left: left + 1, top: top + 1, width: right - left - 2, height: bottom - top - 2 })
    .webp({ quality: 82 })
    .toFile(resolve(output, `${name}.webp`));
  total += result.size;
}
process.stdout.write(`Exported ${names.length} covers (${Math.round(total / 1024)} KB total)\n`);
