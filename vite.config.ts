import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { createLazyChunkPolicy } from "./build/lazyChunks";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicMetadata = JSON.parse(fs.readFileSync(path.join(__dirname, 'src/constants/publicMetadata.json'), 'utf8'));

function publicPageMetadata() {
  const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return {
    name: 'public-page-metadata',
    transformIndexHtml(html: string) {
      return html
        .replaceAll('__PUBLIC_TITLE__', escapeHtml(publicMetadata.title))
        .replaceAll('__PUBLIC_DESCRIPTION__', escapeHtml(publicMetadata.description));
    },
  };
}

const lazyChunks = createLazyChunkPolicy();

export default defineConfig({
  plugins: [react(), publicPageMetadata(), lazyChunks.plugin],
  server: {
    watch: {
      ignored: ['**/.vite-log.txt', '**/.vite-out.txt', '**/.vite-err.txt'],
    },
    // Dev saja: SPA dan API satu host (model Opsi B / AGENTS.md). `npm run dev`
    // + `npm run dev:api` cukup — request /api diteruskan ke API lokal, sama
    // seperti nginx mem-proxy di produksi. Tanpa ini, /api mengarah ke dev
    // server Vite sendiri dan gagal. Produksi tidak terpengaruh (VITE_API_URL).
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // jsPDF .html()/.svg() tidak dipakai — deps render-DOM (canvg,
      // dompurify, html2canvas, ~380 kB) di-stub agar keluar dari bundle.
      "canvg": path.resolve(__dirname, "src/stubs/empty.js"),
      "dompurify": path.resolve(__dirname, "src/stubs/empty.js"),
      "html2canvas": path.resolve(__dirname, "src/stubs/empty.js"),
    },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        experimentalMinChunkSize: 0,
        onlyExplicitManualChunks: true,
        manualChunks: lazyChunks.manualChunks,
      },
    },
    minify: 'terser',
    modulePreload: { polyfill: false },
    terserOptions: {
      // Vite menyalakan satu worker terser per CPU dan tidak memberi batas
      // memori per worker; pada mesin banyak-core (di sini 20) jumlah itu
      // menembus commit limit Windows sehingga build gagal dengan
      // "Worker terminated due to reaching memory limit" / "Zone Allocation
      // failed" — terukur 3 dari 8 worker gagal saat diuji terpisah. Vite
      // mengeluarkan `maxWorkers` dari opsi sebelum meneruskannya ke terser,
      // jadi nilai ini murni pengaturan jumlah worker.
      maxWorkers: 4,
      // Vite 6 embeds an older ECMA union; validate against installed Terser.
      // @ts-expect-error Terser supports ES2022, unlike Vite 6's bundled type.
      ecma: 2022 satisfies import('terser').ECMA,
      compress: { pure_new: true, passes: 2, booleans_as_integers: false, keep_fargs: false, drop_debugger: true },
      format: { comments: false, semicolons: false },
    },
  },
});
