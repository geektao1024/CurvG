/**
 * Step-1.5 photo eval fixtures (docs/SOLVER_PLAN.md §6): render every
 * problem in problems.json as a photo-like JPEG in two styles, plus
 * worksheets with four numbered problems, so run-photo-eval.ts can measure
 * how often a problem read from a photo is solved correctly.
 *
 * - print: textbook type on off-white paper, a problem number, slight
 *   rotation and perspective, uneven light, JPEG noise.
 * - hand: a handwriting font in blue ink on lined paper, more rotation,
 *   a little blur.
 * - sheet: four numbered problems on one page (tests the problem picker).
 *
 * These are proxies for real phone photos: synthetic, so the ground truth is
 * known. Usage: node scripts/solver-eval/render-photos.mjs
 * Writes scripts/solver-eval/photos/ (gitignored).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const require = createRequire(join(root, 'package.json'));
const { chromium } = require('playwright-core');

const outDir = join(here, 'photos');
mkdirSync(outDir, { recursive: true });
const problems = JSON.parse(readFileSync(join(here, 'problems.json'), 'utf8'));

const katexCss = pathToFileURL(
  join(root, 'node_modules/katex/dist/katex.min.css')
).href;
const katexJs = pathToFileURL(
  join(root, 'node_modules/katex/dist/katex.min.js')
).href;

const page = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${katexCss}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@500&family=Kalam&display=block">
<script src="${katexJs}"></script>
<style>
  body { margin: 0; background: #3a3a38; }
  #stage { width: 1100px; padding: 60px; }
  .sheet { position: relative; padding: 48px 56px; box-shadow: 0 10px 40px rgba(0,0,0,.45); }
  .print { background: #fbf9f3; color: #1b1b1b; font: 30px/1.55 Georgia, 'Times New Roman', serif; }
  .hand { color: #1d3b8f; font: 40px/1.6 'Caveat', 'Kalam', cursive;
    background: #fdfcf7 repeating-linear-gradient(#fdfcf7 0 62px, #b7cbe6 62px 64px); }
  .hand .katex, .hand .katex * { font-family: 'Caveat', 'Kalam', cursive !important; }
  .num { font-weight: bold; margin-right: 14px; }
  .item { margin: 0 0 34px; }
  .light { position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(115deg, rgba(255,255,255,.0) 30%, rgba(0,0,0,.10) 100%); }
</style></head><body><div id="stage"></div></body></html>`;

/** Plain prompts get typographic superscripts; LaTeX goes through KaTeX. */
function toHtml(prompt) {
  return `__RENDER__${JSON.stringify(prompt)}`;
}

const browser = await chromium.launch({
  executablePath:
    '/Users/mac/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell',
});
const ctx = await browser.newContext({ deviceScaleFactor: 1 });
const tab = await ctx.newPage();
const htmlPath = join(outDir, '_page.html');
writeFileSync(htmlPath, page);
await tab.goto(pathToFileURL(htmlPath).href);
await tab.waitForFunction(() => window.katex && document.fonts.ready);
await tab.evaluate(() => document.fonts.load('40px Caveat'));

// Deterministic pseudo-random per id.
function rand(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

async function shoot(name, style, items, seed) {
  const r = rand(seed);
  const rot = (r() * 2 - 1) * (style === 'hand' ? 4 : 2);
  const skew = (r() * 2 - 1) * 6;
  const blur = style === 'hand' ? 0.6 : 0.3;
  await tab.evaluate(
    ({ style, items, rot, skew, blur }) => {
      const render = (prompt) => {
        const esc = (s) =>
          s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const tex = (src, display) => {
          try {
            return window.katex.renderToString(src, {
              throwOnError: true,
              displayMode: display,
            });
          } catch {
            return esc(src);
          }
        };
        // Delimited LaTeX: \( \), $ $ (not money: $ followed by a digit).
        let src = prompt;
        const parts = [];
        const re = /\\\((.+?)\\\)|\$(?!\d)(.+?)\$/g;
        let last = 0;
        let m;
        while ((m = re.exec(src))) {
          parts.push({ text: src.slice(last, m.index) });
          parts.push({ tex: m[1] ?? m[2] });
          last = m.index + m[0].length;
        }
        parts.push({ text: src.slice(last) });
        return parts
          .map((p) => {
            if (p.tex !== undefined) return tex(p.tex, false);
            const t = p.text;
            // Bare LaTeX (starts with a command): render the whole run.
            if (/\\[a-zA-Z]+/.test(t)) return tex(t, false);
            return esc(t)
              .replace(/\^\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, '<sup>$1</sup>')
              .replace(/\^(-?[0-9a-zA-Z.\/]+)/g, '<sup>$1</sup>')
              .replace(/sqrt\(/g, '√(');
          })
          .join('');
      };
      const stage = document.getElementById('stage');
      const numbered = items.length > 1;
      stage.innerHTML = `<div class="sheet ${style}" style="transform: perspective(1400px) rotateX(${skew / 2}deg) rotateY(${skew}deg) rotate(${rot}deg); filter: blur(${blur}px)">${items
        .map(
          (it, i) =>
            `<div class="item"><span class="num">${numbered ? `${i + 1}.` : `${it.n}.`}</span>${render(it.prompt)}</div>`
        )
        .join('')}<div class="light"></div></div>`;
    },
    { style, items, rot, skew, blur }
  );
  const buf = await tab.locator('#stage').screenshot({
    type: 'jpeg',
    quality: style === 'hand' ? 62 : 70,
  });
  writeFileSync(join(outDir, `${name}.jpg`), buf);
}

const manifest = [];
for (const [i, p] of problems.entries()) {
  for (const style of ['print', 'hand']) {
    const name = `${p.id}-${style}`;
    await shoot(name, style, [{ prompt: p.prompt, n: (i % 23) + 1 }], name);
    manifest.push({ file: `${name}.jpg`, style, ids: [p.id] });
  }
}
// Worksheets: four consecutive problems, numbered 1–4.
for (let s = 0; s + 4 <= problems.length && s < 40; s += 4) {
  const group = problems.slice(s, s + 4);
  const name = `sheet-${String(s / 4 + 1).padStart(2, '0')}`;
  await shoot(
    name,
    'print',
    group.map((p) => ({ prompt: p.prompt })),
    name
  );
  manifest.push({
    file: `${name}.jpg`,
    style: 'sheet',
    ids: group.map((p) => p.id),
  });
}
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
await browser.close();
console.log(`wrote ${manifest.length} images to ${outDir}`);
