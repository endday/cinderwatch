#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(__dirname);

const args = process.argv.slice(2);
const flags = new Set(args.filter(a => a.startsWith('--')));
const extraOuts = args.filter(a => !a.startsWith('--'));

const checkOnly = flags.has('--check');
const watchMode = flags.has('--watch');
const minify = flags.has('--minify');

function emitHtml(code) {
  if (/<\/script/i.test(code)) {
    throw new Error('Bundled JavaScript contains forbidden </script tag');
  }
  const shellPath = path.join(ROOT, 'src', 'shell.html');
  const shell = fs.readFileSync(shellPath, 'utf8');
  if (!shell.includes('/*__BUNDLE__*/')) {
    throw new Error('src/shell.html is missing /*__BUNDLE__*/ placeholder');
  }
  const html = shell.replace('/*__BUNDLE__*/', () => code);
  const outs = [path.join(ROOT, 'index.html'), ...extraOuts];
  for (const out of outs) {
    fs.writeFileSync(out, html, 'utf8');
  }
  console.log(`built ${html.length} bytes (bundle ${code.length} bytes) -> ${outs.join(', ')}`);
}

function checkSyntax(code) {
  const tmpFile = path.join(os.tmpdir(), `cinderwatch-check-${process.pid}.js`);
  try {
    fs.writeFileSync(tmpFile, code, 'utf8');
    execFileSync(process.execPath, ['--check', tmpFile], { stdio: 'pipe' });
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

const buildOptions = {
  entryPoints: [path.join(ROOT, 'src', 'app', 'main.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  treeShaking: true,
  minify,
  write: false,
  logLevel: 'info',
  plugins: [
    {
      name: 'cinderwatch-post-build',
      setup(build) {
        build.onEnd(result => {
          if (result.errors.length > 0) return;
          const out = result.outputFiles && result.outputFiles[0];
          if (!out) return;
          const code = out.text;
          if (checkOnly) checkSyntax(code);
          emitHtml(code);
        });
      },
    },
  ],
};

if (watchMode) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log('watching src/ for changes...');
} else {
  await esbuild.build(buildOptions);
}
