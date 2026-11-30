import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/export-expert-covers.mjs <4x4-sheet.png>');
const names = [
  'civil-engineer',
  'architect',
  'property-valuator',
  'legal-consultant',
  'site-supervisor',
  'surveyor',
  'geotechnical-engineer',
  'structural-engineer',
  'hvac-specialist',
  'safety-officer',
  'vastu-consultant',
  'space-planner',
  'interior-designer',
  'auditor',
  'accountant',
  'astrologer',
];
const output = resolve('apps/web/public/images/services/experts');
await mkdir(output, { recursive: true });
const { width, height } = await sharp(source).metadata();
if (!width || !height) throw new Error('Source has no dimensions');
let total = 0;
for (const [index, name] of names.entries()) {
  const col = index % 4;
  const row = Math.floor(index / 4);
  const left = Math.round((col * width) / 4);
  const top = Math.round((row * height) / 4);
  const right = Math.round(((col + 1) * width) / 4);
  const bottom = Math.round(((row + 1) * height) / 4);
  const result = await sharp(source)
    .extract({ left: left + 1, top: top + 1, width: right - left - 2, height: bottom - top - 2 })
    .webp({ quality: 82 })
    .toFile(resolve(output, `${name}.webp`));
  total += result.size;
}
process.stdout.write(
  `Exported ${names.length} expert covers (${Math.round(total / 1024)} KB total)\n`,
);
