import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 仓库根的 index.html 是提交进 git 的发布产物，不能同时当源入口，所以站点根放在 src/（入口是 src/index.html）。
export default defineConfig({
  root: 'src',
  plugins: [viteSingleFile()],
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
});
