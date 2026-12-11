import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 发布构建（tools/build.mjs 默认传 --mode release，直接跑 vite build 也是）注入 __CW_RELEASE__=true：
// main.js 据此不挂 window.__cw、忽略作弊类网址参数。只有显式的 development 模式保留调试入口。
function isRelease(mode) {
  return mode !== 'development';
}

// 发布构建里把 main.js 中两个标记之间的调试块整段删掉，不依赖打包器会不会自己折叠常量。
// 标记被改坏时删不掉也不会出错：main.js 里还有一层 if (!RELEASE) 兜底。
function stripDebugBlocks() {
  let release = false;
  return {
    name: 'cinderwatch-strip-debug',
    apply: 'build',
    configResolved(config) {
      release = isRelease(config.mode);
    },
    transform(code, id) {
      if (!release || !/[\\/]src[\\/]app[\\/]main\.js$/.test(id)) return null;
      const out = code.replace(/\/\* @cw-debug-start \*\/[\s\S]*?\/\* @cw-debug-end \*\//g, '');
      return out === code ? null : { code: out, map: null };
    },
  };
}

// 仓库根的 index.html 是提交进 git 的发布产物，不能同时当源入口，所以站点根放在 src/（入口是 src/index.html）。
export default defineConfig(({ mode }) => ({
  root: 'src',
  plugins: [stripDebugBlocks(), viteSingleFile()],
  define: { __CW_RELEASE__: JSON.stringify(isRelease(mode)) },
  server: {
    // three.js 从仓库根的 vendor/ 加载，在站点根之外，需要放行。
    fs: { allow: ['..'] },
  },
  build: {
    // 用绝对路径：emptyOutDir 会在每次构建时清空整个输出目录，路径不能有歧义。
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
    target: 'es2020',
    // Vite 默认压缩。这里保持产物可读，需要压缩时用 `npm run build -- --minify`。
    minify: false,
    // 只有一个入口、没有动态导入，不需要 modulepreload 的 polyfill。
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
  },
}));
