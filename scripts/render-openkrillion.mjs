// Build the static solonsol.xyz entrypoint for the OpenKrillion repository.
// Upstream is a Cloudflare Worker app; this renders its homepage/pages and
// localizes asset paths so it can run from /games/openkrillion/ on GitHub Pages.
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dest = path.resolve(process.argv[2] || '');
if (!process.argv[2]) throw new Error('usage: render-openkrillion.mjs <openkrillion-directory>');

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const htmlModule = await import(pathToFileURL(path.join(dest, 'src/html.mjs')).href);
const docsModule = await import(pathToFileURL(path.join(dest, 'src/docs.mjs')).href);
const { homePage, infoPage } = htmlModule;
const { documents } = docsModule;

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const docs = documents();

function localizeHtml(html) {
  let out = html;
  // Root-relative asset and page paths -> paths under /games/openkrillion/.
  out = out.replace(/(["'(])\/assets\//g, '$1./public/assets/');
  out = out.replace(/(["'(])\/style\.css/g, '$1./public/style.css');
  out = out.replace(/(["'(])\/app\.mjs/g, '$1./public/app.mjs');
  out = out.replaceAll('href="/privacy"', 'href="./privacy.html"');
  out = out.replaceAll('href="/about"', 'href="./about.html"');
  for (const href of Object.keys(docs)) {
    out = out.replaceAll(`href="${href}"`, `href=".${href}"`);
  }
  out = out.replaceAll('href="/?lang=en"', 'href="./"');
  out = out.replaceAll('href="/?lang=zh"', 'href="./zh.html"');
  out = out.replaceAll('href="/"', 'href="./"');
  return out;
}

const overlayCss = `<style id="solonsol-openkrillion-style">
  .solonsol-back-link {
    position: fixed;
    top: 14px;
    left: 14px;
    z-index: 100000;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-radius: 8px;
    border: 1px solid rgba(20, 241, 149, 0.4);
    background: #111;
    color: #EDEDED !important;
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace !important;
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    text-decoration: none !important;
    line-height: 1.2;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
    transition: border-color .2s ease, background .2s ease, transform .2s ease;
  }
  .solonsol-back-link:hover {
    border-color: #14F195;
    background: #181818;
    transform: translateY(-1px);
  }
  #solonsol-credit {
    position: fixed;
    left: 50%;
    bottom: max(8px, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 99999;
    max-width: calc(100vw - 24px);
    padding: 0 4px;
    margin: 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
    font-size: 11px;
    font-weight: 500;
    line-height: 1.5;
    letter-spacing: 0.01em;
    text-align: center;
    white-space: nowrap;
    color: #fff;
    opacity: 0.55;
    mix-blend-mode: difference;
    pointer-events: none;
    user-select: none;
    -webkit-user-select: none;
  }
  #solonsol-credit a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
    pointer-events: auto;
    cursor: pointer;
  }
  @media (max-width: 1199px) {
    body[data-phase="intro"] .menu-btn,
    body[data-phase="done"] .menu-btn { top: 58px !important; }
  }
  @media (max-width: 699px) {
    .guide-toggle { bottom: 30px !important; }
  }
  @media (max-width: 520px) {
    .solonsol-back-link { top: 10px; left: 10px; padding: 7px 10px; font-size: 10px; }
    #solonsol-credit { font-size: 10px; }
  }
</style>`;

const overlayMarkup = `${overlayCss}
<a class="solonsol-back-link" href="../">← games</a>
<footer id="solonsol-credit" aria-label="Game license credit">
  <a href="./license.html" target="_blank" rel="noopener">MIT License</a> - Copyright (c) 2026 OpenKrillion contributors
</footer>`;

function injectGameOverlay(rawHtml) {
  let page = localizeHtml(rawHtml);
  page = page.replace(
    '<script type="module" src="./public/app.mjs"></script>',
    '<script type="module" src="./solonsol-static-api.mjs"></script><script type="module" src="./public/app.mjs"></script>',
  );
  if (!page.includes('./solonsol-static-api.mjs')) {
    throw new Error('Could not inject static API into upstream homepage');
  }
  return page.replace('</body>', `${overlayMarkup}\n</body>`);
}

let index = injectGameOverlay(homePage('en', {}));
await writeFile(path.join(dest, 'index.html'), index, 'utf8');
await writeFile(path.join(dest, 'zh.html'), injectGameOverlay(homePage('zh', {})), 'utf8');

for (const [route, filename] of [['/privacy', 'privacy.html'], ['/about', 'about.html']]) {
  await writeFile(path.join(dest, filename), localizeHtml(infoPage(route)), 'utf8');
}

for (const [route, body] of Object.entries(docs)) {
  await writeFile(path.join(dest, route.replace(/^\//, '')), body, 'utf8');
}

const licenseText = await readFile(path.join(dest, 'LICENSE'), 'utf8');
const licensePage = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>MIT License — OpenKrillion</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: #050607;
      color: #EDEDED;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      -webkit-font-smoothing: antialiased;
    }
    .wrap {
      max-width: 760px;
      margin: 0 auto;
      padding: 72px 22px 48px;
    }
    .back-link {
      position: fixed;
      top: 14px;
      left: 14px;
      display: inline-flex;
      align-items: center;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid rgba(20, 241, 149, 0.4);
      background: #111;
      color: #EDEDED;
      font-size: 11px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      text-decoration: none;
    }
    .back-link:hover { border-color: #14F195; }
    h1 {
      margin: 0 0 8px;
      font-size: clamp(24px, 5vw, 36px);
      letter-spacing: 0.02em;
    }
    p.meta {
      margin: 0 0 26px;
      color: #8a8a8a;
      font-size: 12px;
      line-height: 1.7;
    }
    p.meta a { color: #14F195; }
    pre {
      margin: 0;
      padding: 22px;
      overflow-x: auto;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.035);
      color: #EDEDED;
      font: inherit;
      font-size: 12.5px;
      line-height: 1.7;
      white-space: pre-wrap;
    }
  </style>
</head>
<body>
  <a class="back-link" href="./">← back to game</a>
  <main class="wrap">
    <h1>MIT License</h1>
    <p class="meta">
      OpenKrillion by OpenKrillion contributors —
      <a href="https://github.com/VulcanEon/openkrillion.com-service" target="_blank" rel="noopener">VulcanEon/openkrillion.com-service</a>.
      This page mirrors the repository's <code>LICENSE</code> file —
      <a href="./LICENSE" target="_blank" rel="noopener">view raw LICENSE</a>.
    </p>
    <pre>${escapeHtml(licenseText)}</pre>
  </main>
</body>
</html>
`;
await writeFile(path.join(dest, 'license.html'), licensePage, 'utf8');

// Localize paths in the copied runtime files.
for (const file of ['public/app.mjs', 'public/ocean.mjs', 'public/presentation.mjs']) {
  const filePath = path.join(dest, file);
  let body = await readFile(filePath, 'utf8');
  body = body.replace(/(["'`])\/assets\//g, '$1./public/assets/');
  await writeFile(filePath, body, 'utf8');
}
{
  const filePath = path.join(dest, 'public/style.css');
  let css = await readFile(filePath, 'utf8');
  css = css.replaceAll("url('/assets/", "url('./assets/").replaceAll('url("/assets/', 'url("./assets/');
  await writeFile(filePath, css, 'utf8');
}

await copyFile(path.join(scriptDir, 'openkrillion-static-api.mjs'), path.join(dest, 'solonsol-static-api.mjs'));
console.log(`Rendered static OpenKrillion entrypoint in ${dest}`);
