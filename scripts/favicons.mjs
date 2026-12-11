/**
 * Site icons, rendered from public/favicon.svg in Chrome:
 *
 * - public/favicon.ico            16, 32 and 48 px PNGs in one ICO
 * - public/favicon-96x96.png      the PNG icon Google Search can pick
 * - public/apple-touch-icon.png   180 px, full-bleed square (iOS rounds it)
 * - public/icon-512.png           the Organization logo in the home JSON-LD
 *
 *   pnpm icons
 *
 * Rerun after editing favicon.svg. The SVG is inlined into the page, not
 * loaded through <img>: the old apple-touch-icon was a screenshot of an
 * image that failed to load, a dark square with a broken-image glyph, and
 * Google showed it as CurvG's icon. Each file is checked for the light G
 * before it is written. Uses the system Chrome (CHROME_PATH overrides).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME =
  process.env.CHROME_PATH ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const svg = await readFile(`${ROOT}public/favicon.svg`, 'utf8');
/** iOS masks the icon itself: fill the square, no rounded corners. */
const fullBleed = svg.replace(
  /<rect [^>]*\/>/,
  '<rect width="64" height="64" fill="#1d2321"/>'
);
if (fullBleed === svg)
  throw new Error('favicon.svg: background rect not found');

const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function render(source, size) {
  await page.setViewportSize({ width: size, height: size });
  const sized = source.replace(
    '<svg ',
    `<svg width="${size}" height="${size}" `
  );
  await page.setContent(
    `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block}</style></head><body>${sized}</body></html>`
  );
  // Let the resized viewport paint before the shot (a first run once
  // caught a blank frame at 96 px).
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done))
      )
  );
  const png = await page.screenshot({ omitBackground: true });
  // The G is the light stroke: make sure it was drawn.
  const light = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, img.width, img.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 200 && data[i + 1] > 200 && data[i + 3] > 200) count += 1;
    }
    return count / (img.width * img.height);
  }, png.toString('base64'));
  if (light < 0.04) {
    throw new Error(`${size}px render has no visible G (${light.toFixed(3)})`);
  }
  return png;
}

/** An ICO whose entries are PNGs (every current browser reads these). */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, at);
    header.writeUInt8(size >= 256 ? 0 : size, at + 1);
    header.writeUInt8(0, at + 2);
    header.writeUInt8(0, at + 3);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

const out = async (name, data) => {
  await writeFile(`${ROOT}public/${name}`, data);
  console.log('wrote', `public/${name}`, `${data.length} B`);
};

const icoSizes = [16, 32, 48];
const icoImages = [];
for (const size of icoSizes) {
  icoImages.push({ size, png: await render(svg, size) });
}
await out('favicon.ico', ico(icoImages));
await out('favicon-96x96.png', await render(svg, 96));
await out('apple-touch-icon.png', await render(fullBleed, 180));
await out('icon-512.png', await render(fullBleed, 512));

await browser.close();
