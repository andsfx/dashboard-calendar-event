import type { GetManualChunk, OutputBundle } from 'rollup';
import type { Plugin } from 'vite';

const LAZY_PACKAGES = new Set([
  'react-markdown', 'remark-gfm', 'unist-util-visit',
  'jspdf', 'jspdf-autotable', 'qr-creator', 'gsap',
]);

interface ModuleGraph {
  getModuleIds(): Iterable<string>;
  getModuleInfo(id: string): { importedIds: readonly string[] } | null;
}

export function packageName(id: string): string | undefined {
  const normalized = id.replace(/\\/g, '/');
  const marker = '/node_modules/';
  const start = normalized.lastIndexOf(marker);
  if (start < 0) return undefined;
  const parts = normalized.slice(start + marker.length).split('/');
  const name = parts[0];
  if (!name) return undefined;
  return name.startsWith('@') && parts[1] ? `${name}/${parts[1]}` : name;
}

function isSharedHelper(id: string): boolean {
  return /^\0(?:commonjsHelpers\.js|commonjs-dynamic-modules|vite\/(?:preload-helper|modulepreload-polyfill)\.js)(?:\?|$)/.test(id);
}

export function findLazyModules(graph: ModuleGraph): ReadonlySet<string> {
  const ids = Array.from(graph.getModuleIds());
  const isRoot = (id: string) => LAZY_PACKAGES.has(packageName(id) ?? '');
  function closure(roots: string[], stopAtLazyRoot: boolean): Set<string> {
    const visited = new Set<string>();
    const pending = [...roots];
    while (pending.length) {
      const id = pending.pop();
      if (id === undefined || visited.has(id) || (stopAtLazyRoot && isRoot(id))) continue;
      visited.add(id);
      pending.push(...graph.getModuleInfo(id)?.importedIds ?? []);
    }
    return visited;
  }
  const candidates = closure(ids.filter(isRoot), false);
  const shared = closure(ids.filter(id => !packageName(id)), true);
  return new Set(Array.from(candidates).filter(id => packageName(id) && !shared.has(id)));
}

export function assertLazyEntryChunks(bundle: OutputBundle, lazyModules: ReadonlySet<string>): void {
  const entries = Object.values(bundle).filter(item => item.type === 'chunk' && item.isEntry);
  function fail(message: string): never {
    throw new Error(`[assert-lazy-entry-chunks] ${message}`);
  }
  if (entries.length === 0) fail('Chunk entry tidak ditemukan.');
  const pending = entries.map(entry => entry.fileName);
  const visited = new Set<string>();
  while (pending.length) {
    const file = pending.pop();
    if (file === undefined || visited.has(file)) continue;
    visited.add(file);
    const chunk = bundle[file];
    if (!chunk || chunk.type !== 'chunk') fail(`Output impor statis tidak ditemukan: ${file}.`);
    for (const [id, module] of Object.entries(chunk.modules)) {
      if (module.renderedLength > 0 && lazyModules.has(id)) {
        fail(`Kode fitur lazy masuk jalur boot ${file}: ${id}.`);
      }
    }
    for (const imported of chunk.imports) {
      if (!/(?:^|\/)vendor-[^/]+\.js$/.test(imported)) {
        fail(`${file} mengimpor statis ${imported}; hanya vendor boleh berada di jalur boot.`);
      }
      pending.push(imported);
    }
  }
}

export function createLazyChunkPolicy(): { manualChunks: GetManualChunk; plugin: Plugin } {
  let lazyModules: ReadonlySet<string> | undefined;
  const classify = (graph: ModuleGraph) => lazyModules ??= findLazyModules(graph);
  return {
    manualChunks(id, graph) {
      if (isSharedHelper(id)) return 'vendor';
      if (!packageName(id) || classify(graph).has(id)) return undefined;
      return 'vendor';
    },
    plugin: {
      name: 'assert-lazy-entry-chunks',
      apply: 'build',
      buildStart() { lazyModules = undefined; },
      generateBundle(_options, bundle) {
        assertLazyEntryChunks(bundle, classify(this));
      },
    },
  };
}
