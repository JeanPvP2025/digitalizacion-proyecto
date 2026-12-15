import fs from 'node:fs';
import path from 'node:path';

const catalogPath = path.resolve('lib/catalog-data/verified-reference-products.json');
const targetDir = path.resolve('public/images/pc-builder');

if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const data = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

console.log(`Starting localization of ${data.products.length} PC Builder images...`);

let downloaded = 0;
let skipped = 0;
let errors = 0;

for (const product of data.products) {
  const fileName = `${product.id}.jpg`;
  const filePath = path.join(targetDir, fileName);

  if (fs.existsSync(filePath) && fs.statSync(filePath).size > 1000) {
    skipped++;
    continue;
  }

  try {
    const res = await fetch(product.imageUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });

    if (!res.ok) {
      console.warn(`Failed to fetch ${product.id} (${res.status}): ${product.imageUrl}`);
      errors++;
      continue;
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(filePath, buffer);
    downloaded++;
    process.stdout.write(`Downloaded ${downloaded}/${data.products.length}: ${product.id}\n`);
  } catch (err) {
    console.error(`Error downloading ${product.id}:`, err.message);
    errors++;
  }
}

console.log(`Finished: ${downloaded} downloaded, ${skipped} skipped, ${errors} errors.`);
