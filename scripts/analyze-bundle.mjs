#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { decode } from '@jridgewell/sourcemap-codec';

const root = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const analysisDir = path.join(root, '.deploy', 'tb3-analysis');
const reportPath = path.join(analysisDir, 'report.json');

if (process.argv.includes('--help')) {
  console.log('Jalankan npm run build, lalu node scripts/analyze-bundle.mjs.');
  console.log('Build analisis dan sourcemap hanya ditulis ke .deploy/tb3-analysis.');
  process.exit(0);
}
assert.equal(process.argv.length, 2, 'Skrip ini hanya menerima opsi --help.');

function inside(parent, target) {
  const relative = path.relative(parent, target);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function guardAnalysisDir() {
  assert.ok(inside(root, analysisDir), 'Folder analisis harus berada di dalam repo.');
  const deployDir = path.dirname(analysisDir);
  if (fs.existsSync(deployDir)) {
    assert.ok(!fs.lstatSync(deployDir).isSymbolicLink(), 'Folder .deploy tidak boleh berupa symlink/junction.');
    assert.equal(path.relative(deployDir, fs.realpathSync(deployDir)), '', 'Realpath .deploy harus sama dengan lokasi yang ditentukan.');
    assert.ok(inside(root, fs.realpathSync(deployDir)), 'Folder .deploy tidak boleh menunjuk ke luar repo.');
  }
  if (fs.existsSync(analysisDir)) {
    assert.ok(!fs.lstatSync(analysisDir).isSymbolicLink(), 'Folder analisis tidak boleh berupa symlink/junction.');
    assert.equal(path.relative(analysisDir, fs.realpathSync(analysisDir)), '', 'Realpath analisis harus sama dengan lokasi yang ditentukan.');
    assert.ok(inside(root, fs.realpathSync(analysisDir)), 'Folder analisis tidak boleh menunjuk ke luar repo.');
  }
  try {
    execFileSync('git', ['check-ignore', '--no-index', '--quiet', path.relative(root, reportPath)], { cwd: root, stdio: 'ignore' });
  } catch {
    throw new Error('Folder analisis harus diabaikan Git sebelum sourcemap dibuat.');
  }
}

function metrics(code) {
  return { bytes: code.length, gzipBytes: gzipSync(code).length, sha256: createHash('sha256').update(code).digest('hex') };
}

function packageName(moduleId) {
  const normalized = moduleId.replaceAll('\\', '/');
  const marker = '/node_modules/';
  const start = normalized.lastIndexOf(marker);
  if (start < 0) return '(non-package)';
  const parts = normalized.slice(start + marker.length).split('/');
  return parts[0].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

function sourceMapAttribution(code, sourceMap) {
  assert.equal(sourceMap.version, 3, 'Format sourcemap tidak didukung.');
  assert.ok(Array.isArray(sourceMap.sources) && sourceMap.sources.length > 0, 'Sourcemap harus memuat source.');
  const decoded = decode(sourceMap.mappings);
  const lines = code.split('\n');
  const generated = new Map();
  let unmappedBytes = 0;
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const segments = decoded[lineIndex] ?? [];
    let cursor = 0;
    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index];
      const start = segment[0];
      const end = segments[index + 1]?.[0] ?? line.length;
      assert.ok(Number.isInteger(start) && start >= cursor && end >= start && end <= line.length, 'Rentang sourcemap tidak valid.');
      unmappedBytes += Buffer.byteLength(line.slice(cursor, start));
      const bytes = Buffer.byteLength(line.slice(start, end));
      if (segment.length < 4) {
        unmappedBytes += bytes;
      } else {
        const source = sourceMap.sources[segment[1]];
        assert.equal(typeof source, 'string', 'Indeks source sourcemap tidak valid.');
        const name = packageName(source);
        generated.set(name, (generated.get(name) ?? 0) + bytes);
      }
      cursor = end;
    }
    unmappedBytes += Buffer.byteLength(line.slice(cursor));
    if (lineIndex < lines.length - 1) unmappedBytes += 1;
  }
  assert.ok(generated.size > 0, 'Tidak ada rentang vendor yang berhasil diatribusikan.');
  const mappedBytes = [...generated.values()].reduce((total, bytes) => total + bytes, 0);
  assert.equal(mappedBytes + unmappedBytes, Buffer.byteLength(code), 'Akuntansi byte vendor tidak lengkap.');
  return { generated, mappedBytes, unmappedBytes };
}

async function main() {
  guardAnalysisDir();
  const assetsDir = path.join(root, 'dist', 'assets');
  assert.ok(fs.existsSync(assetsDir), 'Jalankan npm run build sebelum analisis.');
  const baselineFiles = fs.readdirSync(assetsDir).filter(name => /^vendor-[^/]+\.js$/.test(name));
  assert.equal(baselineFiles.length, 1, 'Build produksi harus memuat tepat satu chunk vendor.');
  const baselineFile = baselineFiles[0];
  const baseline = metrics(fs.readFileSync(path.join(assetsDir, baselineFile)));

  process.env.NODE_ENV = 'production';
  const { build } = await import('vite');
  const moduleGraph = new Map();
  const result = await build({
    root,
    configFile: path.join(root, 'vite.config.ts'),
    mode: 'production',
    logLevel: 'warn',
    plugins: [{
      name: 'vendor-measurement-graph',
      generateBundle() {
        for (const id of this.getModuleIds()) {
          const info = this.getModuleInfo(id);
          if (info) moduleGraph.set(id, { importers: [...info.importers, ...info.dynamicImporters], included: info.isIncluded === true });
        }
      },
    }],
    build: { outDir: analysisDir, emptyOutDir: true, sourcemap: 'hidden', write: true, watch: null },
  });
  const outputs = (Array.isArray(result) ? result : [result]).flatMap(output => output.output ?? []);
  const vendors = outputs.filter(output => output.type === 'chunk' && /^assets\/vendor-[^/]+\.js$/.test(output.fileName));
  assert.equal(vendors.length, 1, 'Build analisis harus memuat tepat satu chunk vendor.');
  const vendor = vendors[0];
  const measured = metrics(Buffer.from(vendor.code));
  assert.equal(measured.sha256, baseline.sha256, 'Kode vendor analisis berbeda dari baseline; hasil tidak dapat dibandingkan.');
  assert.ok(vendor.map, 'Sourcemap vendor tidak tersedia.');
  assert.ok(!vendor.code.includes('sourceMappingURL='), 'Build analisis tidak boleh menambahkan referensi sourcemap ke kode vendor.');

  const attribution = sourceMapAttribution(vendor.code, vendor.map);
  function appImportPath(name) {
    const queue = Object.entries(vendor.modules)
      .filter(([id, module]) => packageName(id) === name && module.renderedLength > 0)
      .map(([id]) => [id]);
    const visited = new Set(queue.map(chain => chain[0]));
    for (let index = 0; index < queue.length; index += 1) {
      const chain = queue[index];
      const current = chain[chain.length - 1];
      if (current.startsWith(path.join(root, 'src').replaceAll('\\', '/') + '/') && moduleGraph.get(current)?.included) {
        return chain.slice().reverse().map(id => id.includes('/node_modules/') ? packageName(id)
          : id.startsWith(root.replaceAll('\\', '/') + '/') ? id.slice(root.length + 1) : id)
          .filter((label, index, labels) => index === 0 || label !== labels[index - 1]);
      }
      for (const importer of moduleGraph.get(current)?.importers ?? []) {
        if (visited.has(importer) || !moduleGraph.has(importer)) continue;
        visited.add(importer);
        queue.push([...chain, importer]);
      }
    }
    return [];
  }
  const packages = new Map();
  const getPackage = name => {
    if (!packages.has(name)) packages.set(name, { name, generatedRangeBytes: 0, rollupRenderedLength: 0, rollupModules: 0, retainedRollupModules: 0, sourceMapSources: 0 });
    return packages.get(name);
  };
  for (const [name, bytes] of attribution.generated) getPackage(name).generatedRangeBytes = bytes;
  for (const source of vendor.map.sources) getPackage(packageName(source)).sourceMapSources += 1;
  for (const [moduleId, module] of Object.entries(vendor.modules)) {
    const row = getPackage(packageName(moduleId));
    row.rollupRenderedLength += module.renderedLength;
    row.rollupModules += 1;
    if (module.renderedLength > 0) row.retainedRollupModules += 1;
  }
  const rows = [...packages.values()].sort((a, b) => b.generatedRangeBytes - a.generatedRangeBytes || a.name.localeCompare(b.name));
  for (const row of rows) row.appImportPath = appImportPath(row.name);
  const report = {
    createdAt: new Date().toISOString(),
    environment: { node: process.version, lockfileSha256: metrics(fs.readFileSync(path.join(root, 'package-lock.json'))).sha256 },
    baseline: { file: 'dist/assets/' + baselineFile, ...baseline },
    analysis: { file: path.relative(root, path.join(analysisDir, vendor.fileName)).replaceAll('\\', '/'), ...measured },
    byteIdenticalToBaseline: true,
    accounting: { mappedRangeBytes: attribution.mappedBytes, unmappedBytes: attribution.unmappedBytes, totalBytes: measured.bytes },
    method: {
      generatedRangeBytes: 'UTF-8 bytes from each generated source-map segment to the next segment on the same line; the last segment extends to end of line. Prefixes, unmapped segments and newlines remain unattributed.',
      interpretation: 'Positional source-map attribution, not exact ownership or independently removable package size. Minifier/shared-code boundaries can be ambiguous.',
      rollupRenderedLength: 'Rollup module renderedLength before Terser; a separate character-length metric, not final UTF-8 or gzip bytes.',
      rollupModules: 'All module metadata entries; retainedRollupModules counts only entries with renderedLength > 0. Loaded entries do not prove that their code survives tree-shaking.',
      appImportPath: 'One shortest dependency path to an included src/ consumer (static or dynamic). Intermediate barrel modules can have no retained code; this is not a claim that the package is needed by every route.',
      gzip: 'Only measured for the entire chunk; package gzip sizes are not additive.',
      dependency: '@jridgewell/sourcemap-codec is supplied transitively by the committed npm lockfile; no package was added.',
    },
    packages: rows,
  };
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log('Vendor: ' + measured.bytes + ' byte; gzip ' + measured.gzipBytes + ' byte; SHA-256 ' + measured.sha256);
  console.log('Atribusi rentang: ' + attribution.mappedBytes + ' byte; tanpa atribusi: ' + attribution.unmappedBytes + ' byte.');
  console.table(rows.slice(0, 15).map(row => ({ package: row.name, generatedRangeBytes: row.generatedRangeBytes, rollupRenderedLength: row.rollupRenderedLength, retainedModules: row.retainedRollupModules })));
  console.log('Laporan: .deploy/tb3-analysis/report.json; seluruh sourcemap tetap di folder privat yang diabaikan Git.');
}

await main();
