/**
 * Zero-dependency bundler: compiles all CSS & ESM JS modules into a single
 * self-contained offline HTML file at dist/medieval_heroes.html
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CSS_FILE = path.join(ROOT, 'src/styles/theme.css');

// Ordered in strict topological dependency order
const JS_MODULES = [
  'src/art/portraits.js',
  'src/data/ranksAndTroops.js',
  'src/data/equipment.js',
  'src/data/tradeGoods.js',
  'src/data/worldData.js',
  'src/data/scenarios.js',
  'src/data/storyEvents.js',
  'src/data/achievements.js',
  'src/data/bonds.js',
  'src/data/codex.js',
  'src/engine/progression.js',
  'src/engine/audioEngine.js',
  'src/engine/saveSystem.js',
  'src/engine/overworldEngine.js',
  'src/engine/battleEngine.js',
  'src/art/overworldMapRenderer.js',
  'src/ui/modals.js',
  'src/ui/app.js',
  'src/main.js',
];

function stripModuleSyntax(code) {
  return code
    // Remove multi-line or single-line import statements
    .replace(/^\s*import[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    // Strip `export ` keyword while keeping declarations intact
    .replace(/^\s*export\s+(?=(const|let|var|function|class)\b)/gm, '');
}

const css = fs.readFileSync(CSS_FILE, 'utf8');
const bundledJs = JS_MODULES.map((rel) => {
  const full = path.join(ROOT, rel);
  const src = fs.readFileSync(full, 'utf8');
  return `\n/* ===== ${rel} ===== */\n${stripModuleSyntax(src)}`;
}).join('\n');

const html = `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>鐵血無名錄：中世紀群英傳 — Chronicles of the Nameless</title>
  <style>
${css}
  </style>
</head>
<body>
  <div id="app"></div>
  <script>
(() => {
'use strict';
${bundledJs}
})();
  </script>
</body>
</html>
`;

const distDir = path.join(ROOT, 'dist');
fs.mkdirSync(distDir, { recursive: true });
const outPath = path.join(distDir, 'medieval_heroes.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Bundled single-file game to ${outPath} (${(html.length / 1024).toFixed(1)} KB)`);
