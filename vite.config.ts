import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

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

/**
 * Penjaga build-time: entry TIDAK boleh meng-import statis apa pun selain
 * `vendor`.
 *
 * Insiden 2026-09-23: chunk `pdf` (jspdf, ~398 kB) di-import statis oleh entry,
 * sehingga (a) engine PDF ikut di jalur boot meski semua pemakaiannya dinamis,
 * dan (b) satu aset menjadi titik gagal tunggal — edge CDN menyajikan
 * `index.html` basi (MIME `text/html`) untuk path chunk itu, entry gagal
 * dimuat, dan SELURUH situs berhenti di skeleton. Kegagalan seperti ini tidak
 * terlihat dari tes unit maupun `tsc`; hanya terdeteksi saat halaman dibuka.
 * Karena itu dijaga di sini, saat build.
 */
function assertLazyEntryChunks() {
  let outDir = "dist";
  return {
    name: "assert-lazy-entry-chunks",
    apply: "build",
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    closeBundle() {
      const assetsDir = path.join(outDir, "assets");
      if (!fs.existsSync(assetsDir)) return;
      const htmlPath = path.join(outDir, "index.html");
      if (!fs.existsSync(htmlPath)) {
        throw new Error(
          "[assert-lazy-entry-chunks] dist/index.html tidak ada. Penjaga entry tidak boleh dilewati.",
        );
      }
      const html = fs.readFileSync(htmlPath, "utf8");
      const entryMatch = html.match(/<script type="module"[^>]*src="\/assets\/(index-[^"]+\.js)"/);
      const entry = entryMatch?.[1];
      if (!entry) {
        throw new Error(
          "[assert-lazy-entry-chunks] script entry tidak ditemukan di dist/index.html. " +
          "Penjaga ini harus gagal, bukan diam — kalau tidak, impor statis di luar vendor lolos tanpa terdeteksi.",
        );
      }
      const src = fs.readFileSync(path.join(assetsDir, entry), "utf8");
      const staticImports = [...src.matchAll(/from"\.\/([A-Za-z0-9_.-]+\.js)"/g)]
        .map(m => m[1])
        .filter(name => !name.startsWith("vendor-"));
      if (staticImports.length > 0) {
        throw new Error(
          `[assert-lazy-entry-chunks] entry ${entry} meng-import statis: ${staticImports.join(", ")}.\n` +
          "Entry hanya boleh memuat chunk `vendor`. Chunk lain harus lewat import() dinamis — " +
          "kalau tidak, aset itu menjadi titik gagal tunggal dan bisa mematikan seluruh aplikasi " +
          "saat CDN menyajikan respons basi. Periksa build.rollupOptions.output.manualChunks.",
        );
      }
      console.log(`[assert-lazy-entry-chunks] ok — ${entry} hanya memuat vendor`);
    },
  };
}

export default defineConfig({
  plugins: [react(), publicPageMetadata(), assertLazyEntryChunks()],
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
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          // Engine PDF (jspdf + jspdf-autotable + fflate/fast-png/@babel/runtime)
          // SENGAJA tidak dipaksa ke chunk sendiri. Dulu ada aturan
          // `if (id.includes("jspdf")) return "pdf"`, dan itu justru membuat
          // chunk `pdf` berisi helper preload Vite; akibatnya entry
          // meng-import chunk `pdf` SECARA STATIS, sehingga seluruh engine
          // (~398 kB) ikut di jalur boot meski semua pemakaiannya sudah
          // `import()` dinamis. Lebih buruk lagi: satu aset itu menjadi titik
          // gagal tunggal — bila edge menyajikan HTML basi untuk path-nya,
          // entry ikut gagal dimuat dan SELURUH situs berhenti di skeleton.
          // Dengan dibiarkan, Rollup menempelkan engine ke chunk pengimpor
          // dinamisnya (buildLetterPdf/buildSchedulePdf/…), dan entry hanya
          // memuat `vendor`.
          if (id.includes("jspdf") || id.includes("fflate") || id.includes("fast-png") || id.includes("@babel/runtime") || id.includes("gsap")) return;
          // Pustaka berat yang HANYA dipakai rute lazy: biarkan Rollup menempelkannya
          // ke chunk pengimpor dinamis, bukan ke `vendor` yang dimuat saat boot.
          // Bila salah satu ternyata dibutuhkan entry, penjaga build di atas gagal
          // dan pustaka itu harus dikembalikan ke vendor.
          const LAZY_ONLY = ["recharts", "shiki", "react-markdown", "remark-gfm", "unist-util-visit", "react-day-picker", "react-resizable-panels", "embla-carousel", "input-otp", "cmdk", "qr-creator"];
          if (LAZY_ONLY.some(p => id.includes(`node_modules/${p}`))) return;
          return "vendor";
        },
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
      ecma: 2022,
      compress: { pure_new: true, passes: 2, booleans_as_integers: false, keep_fargs: false, drop_debugger: true },
      format: { comments: false, semicolons: false },
    },
  },
});
