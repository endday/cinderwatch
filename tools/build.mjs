#!/usr/bin/env node
// 用 Vite 把游戏构建成单文件 dist/index.html，校验后同步到仓库根的 index.html。
//   node tools/build.mjs            构建、校验，并发布到 ./index.html
//   node tools/build.mjs --check    只构建和校验，不覆盖 ./index.html
//   node tools/build.mjs --minify   压缩构建
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const viteArgs = args.filter(a => a === '--minify');
const distHtml = path.join(ROOT, 'dist', 'index.html');
const rootHtml = path.join(ROOT, 'index.html');

const fail = message => {
  console.error('build check failed: ' + message);
  process.exit(1);
};

// 返回内联脚本的长度；有任何问题就退出。
function check(html) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  if (!scripts.length) fail('dist/index.html has no script');
  for (const [, attrs, body] of scripts) {
    if (/\bsrc\s*=/i.test(attrs)) fail('dist/index.html still references an external script: <script' + attrs + '>');
    if (/<\/script/i.test(body)) fail('inline script contains a </script tag');
  }
  if (/<link\b[^>]*rel=["']?stylesheet/i.test(html)) fail('dist/index.html still references an external stylesheet');
  if (html.length < 100000) fail('dist/index.html is only ' + html.length + ' bytes');
  return scripts[scripts.length - 1][2].length;
}

execFileSync(process.execPath, [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', ...viteArgs], {
  cwd: ROOT,
  stdio: 'inherit',
});

const html = fs.readFileSync(distHtml, 'utf8');
const scriptLength = check(html);
if (!checkOnly) fs.writeFileSync(rootHtml, html);
console.log(`${checkOnly ? 'checked' : 'built'} ${html.length} bytes (inline script ${scriptLength} bytes) -> ${checkOnly ? distHtml : rootHtml}`);
