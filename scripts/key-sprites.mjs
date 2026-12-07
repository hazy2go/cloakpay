/**
 * Keys generated sprites out of their black plate into RGBA webp.
 *
 * The sprites are photographed on pure black, so luminance is a faithful alpha:
 * the bright iridescent film and specular highlights stay, the dark interior
 * goes transparent — which is what a real soap bubble does anyway.
 *
 *   node scripts/key-sprites.mjs <sheet.png> <out-prefix> <x,y,w,h> [<x,y,w,h> ...]
 */

import sharp from 'sharp';

const [, , sheet, prefix, ...regions] = process.argv;
if (!sheet || !prefix || regions.length === 0) {
  console.error('usage: key-sprites.mjs <sheet.png> <out-prefix> <x,y,w,h> ...');
  process.exit(1);
}

const SIZE = 512;

for (const [i, region] of regions.entries()) {
  const [left, top, width, height] = region.split(',').map(Number);

  const cut = sharp(sheet)
    .extract({ left, top, width, height })
    .resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0 } });

  const { data: rgb, info } = await cut
    .clone()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Luminance drives alpha. The lift clips near-black sensor noise that would
  // otherwise show as a faint square halo around the sprite.
  const { data: lum } = await cut
    .clone()
    .greyscale()
    .linear(1.45, -14)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const out = Buffer.alloc(info.width * info.height * 4);
  for (let p = 0; p < info.width * info.height; p++) {
    out[p * 4 + 0] = rgb[p * 3 + 0];
    out[p * 4 + 1] = rgb[p * 3 + 1];
    out[p * 4 + 2] = rgb[p * 3 + 2];
    out[p * 4 + 3] = lum[p];
  }

  const file = `public/img/${prefix}-${i + 1}.webp`;
  await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } })
    .webp({ quality: 88, alphaQuality: 92, effort: 6 })
    .toFile(file);
  console.log('✓', file);
}
