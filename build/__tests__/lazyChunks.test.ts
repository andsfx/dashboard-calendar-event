// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { rollup, type OutputBundle } from 'rollup';
import { assertLazyEntryChunks, createLazyChunkPolicy, findLazyModules, packageName } from '../lazyChunks';

function graph(edges: Record<string, string[]>) {
  return {
    getModuleIds: () => Object.keys(edges).values(),
    getModuleInfo: (id: string) => id in edges ? { importedIds: edges[id] ?? [] } : null,
  };
}

const pkg = (name: string) => `/repo/node_modules/${name}/index.js`;
const markdown = pkg('react-markdown');
const parser = pkg('micromark');
const react = pkg('react');
const pdf = pkg('jspdf');
const buffer = pkg('iobuffer');
const helper = '\0commonjsHelpers.js';

describe('packageName', () => {
  it('mengenali separator Windows, scope, dependency bertingkat dan proxy', () => {
    expect(packageName('\0' + String.raw`C:\repo\node_modules\jspdf\dist\entry.js?commonjs-proxy`)).toBe('jspdf');
    expect(packageName('/repo/node_modules/a/node_modules/@scope/b/entry.js')).toBe('@scope/b');
    expect(packageName('/repo/node_modules/react-markdown-extra/index.js')).toBe('react-markdown-extra');
    expect(packageName('/repo/src/markdown.ts')).toBeUndefined();
    expect(packageName(helper)).toBeUndefined();
  });
});

describe('findLazyModules', () => {
  it('memisahkan seluruh dependensi statis fitur, termasuk siklus', () => {
    const modules = findLazyModules(graph({
      '/repo/src/main.ts': [react],
      '/repo/src/article.ts': [markdown],
      [markdown]: [parser, react],
      [parser]: [markdown],
      [react]: [],
    }));
    expect(Array.from(modules).sort()).toEqual([markdown, parser].sort());
  });

  it('mempertahankan dependensi yang juga dipakai aplikasi di luar batas fitur', () => {
    const modules = findLazyModules(graph({
      '/repo/src/main.ts': [buffer],
      '/repo/src/pdf.ts': [pdf],
      [pdf]: [buffer],
      [buffer]: [],
    }));
    expect(Array.from(modules)).toEqual([pdf]);
  });

  it('mempertahankan helper bersama tanpa menjadikan dependensi proxy sebagai shared', () => {
    const proxy = '\0' + buffer + '?commonjs-proxy';
    const modules = findLazyModules(graph({
      '/repo/src/main.ts': [helper],
      '/repo/src/pdf.ts': [pdf],
      [pdf]: [proxy],
      [proxy]: [buffer, helper],
      [buffer]: [helper],
      [helper]: [],
    }));
    expect(Array.from(modules).sort()).toEqual([pdf, proxy, buffer].sort());
  });

  it('menghentikan traversal shared pada akar fitur dan memakai nama paket utuh', () => {
    const similarlyNamed = pkg('react-markdown-extra');
    const modules = findLazyModules(graph({
      '/repo/src/main.ts': [markdown, similarlyNamed],
      [markdown]: [parser],
      [parser]: [],
      [similarlyNamed]: [],
    }));
    expect(modules.has(markdown)).toBe(true);
    expect(modules.has(parser)).toBe(true);
    expect(modules.has(similarlyNamed)).toBe(false);
  });
});

function chunk(fileName: string, imports: string[] = [], modules: Record<string, { renderedLength: number }> = {}, isEntry = false) {
  return { type: 'chunk', fileName, imports, modules, isEntry };
}

describe('assertLazyEntryChunks', () => {
  it('menerima entry dengan vendor statis dan mengabaikan metadata modul terhapus', () => {
    const bundle = {
      'index.js': chunk('index.js', ['assets/vendor-abc.js'], {}, true),
      'assets/vendor-abc.js': chunk('assets/vendor-abc.js', [], { [parser]: { renderedLength: 0 } }),
    };
    expect(() => assertLazyEntryChunks(bundle as unknown as OutputBundle, new Set([parser]))).not.toThrow();
  });

  it('menolak dependensi non-vendor yang bocor melalui vendor', () => {
    const bundle = {
      'index.js': chunk('index.js', ['vendor-abc.js'], {}, true),
      'vendor-abc.js': chunk('vendor-abc.js', ['parser-abc.js']),
      'parser-abc.js': chunk('parser-abc.js'),
    };
    expect(() => assertLazyEntryChunks(bundle as unknown as OutputBundle, new Set())).toThrow(/parser-abc/);
  });

  it.each(['index.js', 'vendor-abc.js'])('menolak kode lazy yang dipertahankan di %s', file => {
    const bundle = {
      'index.js': chunk('index.js', ['vendor-abc.js'], {}, true),
      'vendor-abc.js': chunk('vendor-abc.js'),
    };
    bundle[file as keyof typeof bundle].modules[parser] = { renderedLength: 1 };
    expect(() => assertLazyEntryChunks(bundle as unknown as OutputBundle, new Set([parser]))).toThrow(/micromark/);
  });

  it('menolak entry hilang dan impor yang tidak punya output', () => {
    expect(() => assertLazyEntryChunks({}, new Set())).toThrow(/entry/);
    const bundle = { 'index.js': chunk('index.js', ['vendor-missing.js'], {}, true) };
    expect(() => assertLazyEntryChunks(bundle as unknown as OutputBundle, new Set())).toThrow(/vendor-missing/);
  });

  it('mengunjungi semua entry dan berhenti pada siklus', () => {
    const bundle = {
      'index.js': chunk('index.js', ['vendor-abc.js'], {}, true),
      'other.js': chunk('other.js', [], {}, true),
      'vendor-abc.js': chunk('vendor-abc.js', ['vendor-def.js']),
      'vendor-def.js': chunk('vendor-def.js', ['vendor-abc.js']),
    };
    expect(() => assertLazyEntryChunks(bundle as unknown as OutputBundle, new Set())).not.toThrow();
    bundle['other.js'].modules[parser] = { renderedLength: 1 };
    expect(() => assertLazyEntryChunks(bundle as unknown as OutputBundle, new Set([parser]))).toThrow(/micromark/);
  });
});

async function bundleFixture(eager = false) {
  const policy = createLazyChunkPolicy();
  const sources: Record<string, string> = {
    '/fixture/main.js': `import { value } from '${react}'; globalThis.value = value; ${eager ? `import '${markdown}';` : `globalThis.loadArticle = () => import('/fixture/article.js');`}`,
    '/fixture/article.js': `export { render } from '${markdown}';`,
    [react]: 'export const value = 1;',
    [markdown]: `import { value } from '${react}'; import { parse } from '${parser}'; export const render = text => parse(text) + value; globalThis.markdownLoaded = true;`,
    [parser]: 'export const parse = text => text.toUpperCase();',
  };
  const build = await rollup({
    input: '/fixture/main.js',
    plugins: [{ name: 'fixture', resolveId: id => id in sources ? id : null, load: id => sources[id] }, policy.plugin],
  });
  try {
    return await build.generate({ format: 'es', entryFileNames: '[name].js', chunkFileNames: '[name]-[hash].js', onlyExplicitManualChunks: true, manualChunks: policy.manualChunks });
  } finally {
    await build.close();
  }
}

describe('kebijakan pada output Rollup', () => {
  it('menghasilkan parser hanya di jalur dinamis dengan React di vendor', async () => {
    const { output } = await bundleFixture();
    const chunks = output.filter(item => item.type === 'chunk');
    const vendor = chunks.find(item => item.fileName.startsWith('vendor-'));
    const article = chunks.find(item => item.fileName.startsWith('article-'));
    expect(vendor?.modules).toHaveProperty(react);
    expect(vendor?.modules).not.toHaveProperty(parser);
    expect(article?.modules).toHaveProperty(parser);
    expect(article?.imports).toEqual([vendor?.fileName]);
  });

  it('menggagalkan build ketika akar fitur diimpor entry secara statis', async () => {
    await expect(bundleFixture(true)).rejects.toThrow(/react-markdown|micromark/);
  });
});
