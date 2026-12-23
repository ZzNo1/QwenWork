import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// share-app Vite config（cpd 云端分享服务前端）
// [WorkBuddy|2026-10-22] 原因：随云端分享服务迁入 cpd 隔离区 概述：outDir 相对层级随目录迁移调整（../../ → ../）
// dev: port 5174, proxy /api + /s → 云端分享服务 (8001)
// build: 输出到 ../services/share/static/share-app/（由 FastAPI StaticFiles 服务）
// base: 生产构建时后端在 /static/share-app/ 下服务静态资源，
//       Vite 默认 base "/" 会导致图片等资源路径指向根路径而 404。
export default defineConfig(({ command }) => ({
  base: command === "build" ? "/static/share-app/" : "/",
  plugins: [react()],
  build: {
    outDir: "../services/share/static/share-app",
    // NOTE: emptyOutDir 置为 false，避免 vite 内部 fs.rmSync 在 WorkBuddy
    // safe-delete shim 下触发 trash 而失败（Windows 沙箱回收站不可用）。
    // 构建前由外部脚本（PowerShell Remove-Item）清空输出目录。
    emptyOutDir: false,
    rollupOptions: {
      output: {
        entryFileNames: "main.[hash].js",
        chunkFileNames: "[name].[hash].js",
        assetFileNames: "[name].[hash].[ext]",
      },
    },
  },
  server: {
    port: 5174,
    proxy: {
      "/api": { target: "http://localhost:8001", changeOrigin: true },
      "/s": { target: "http://localhost:8001", changeOrigin: true },
    },
  },
}));
