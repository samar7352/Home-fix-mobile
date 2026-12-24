const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');

const outputDirectory = path.join(__dirname, '..', '..', 'Frontend', 'assets', 'catalog');
const imagePresets = {
  model: { width: 800, height: 600 },
  repair: { width: 900, height: 600 }
};
const allowedTypes = new Map([
  ['image/jpeg', 'jpeg'],
  ['image/png', 'png'],
  ['image/webp', 'webp']
]);

class CatalogImageError extends Error {}

async function optimizeCatalogImage(file, kind) {
  const preset = imagePresets[kind];
  if (!preset || !file || !Buffer.isBuffer(file.buffer) || !allowedTypes.has(file.mimetype)) {
    throw new CatalogImageError('Choose a valid JPEG, PNG, or WebP catalog image.');
  }

  let metadata;
  try {
    metadata = await sharp(file.buffer, {
      failOn: 'error',
      limitInputPixels: 40_000_000
    }).metadata();
  } catch {
    throw new CatalogImageError('The uploaded catalog image could not be read.');
  }

  if (metadata.format !== allowedTypes.get(file.mimetype)
    || !metadata.width || !metadata.height
    || metadata.width * metadata.height > 40_000_000) {
    throw new CatalogImageError('Choose a valid JPEG, PNG, or WebP catalog image.');
  }

  let optimized;
  try {
    optimized = await sharp(file.buffer, {
      failOn: 'error',
      limitInputPixels: 40_000_000
    })
      .rotate()
      .resize({
        ...preset,
        fit: 'cover',
        position: 'centre'
      })
      .webp({ quality: 82, effort: 4 })
      .toBuffer();
  } catch {
    throw new CatalogImageError('The uploaded catalog image could not be processed.');
  }

  const filename = `${crypto.randomUUID()}.webp`;
  await fs.mkdir(outputDirectory, { recursive: true });
  await fs.writeFile(path.join(outputDirectory, filename), optimized, { flag: 'wx' });
  return `/assets/catalog/${filename}`;
}

module.exports = { CatalogImageError, imagePresets, optimizeCatalogImage };
