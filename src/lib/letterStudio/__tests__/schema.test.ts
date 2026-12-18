import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parsePair, parsePairs, LetterPairSchema } from '../schema';
import type { LetterPair } from '../schema';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const now = new Date('2026-11-08T00:00:00Z').toISOString();

function pair(overrides: Partial<LetterPair> = {}): LetterPair {
  return {
    id: 'evt_1',
    eventId: 'evt_1',
    title: 'Test',
    ske: { nomorSurat: '041/MMB/VII/2026', namaEvent: 'Lomba' },
    sik: { nomorSurat: '041A/MMB/MKT.SIKI/VII/2026', namaEvent: 'Lomba' },
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    publishedIds: { ske: 'a', sik: 'b' },
    ...overrides,
  };
}

describe('LetterPairSchema pure TypeScript validation (zero zod in client bundle)', () => {
  it('does not import zod into client bundle (P2-7a)', () => {
    const schemaSrc = fs.readFileSync(path.resolve(__dirname, '../schema.ts'), 'utf8');
    expect(schemaSrc).not.toMatch(/from\s+['"]zod['"]/);
  });

  it('accepts a full pair via parsePair, safeParse, and parse', () => {
    expect(parsePair(pair())).toEqual(pair());
    expect(LetterPairSchema.safeParse(pair()).success).toBe(true);
    expect(LetterPairSchema.parse(pair())).toEqual(pair());
  });

  it('tolerates missing optional fields and supplies defaults', () => {
    const minimal = parsePair({ id: 'x' });
    expect(minimal?.id).toBe('x');
    expect(minimal?.title).toBe('');
    expect(minimal?.ske).toEqual({});
    expect(minimal?.sik).toEqual({});
    expect(minimal?.status).toBe('draft');
    expect(minimal?.createdAt).toBeTruthy();
    expect(minimal?.updatedAt).toBeTruthy();
  });

  it('rejects corrupt shapes without throwing in safeParse/parsePair, and throws in parse', () => {
    expect(parsePair(null)).toBeNull();
    expect(parsePair(undefined)).toBeNull();
    expect(parsePair('nope')).toBeNull();
    expect(parsePair([])).toBeNull();
    expect(parsePair({ id: '', ske: {}, sik: {} })).toBeNull();
    expect(parsePair({ id: 123, ske: 'not-an-object', sik: {} })).toBeNull();
    expect(parsePair({ id: 'x', ske: [], sik: {} })).toBeNull();
    expect(parsePair({ id: 'x', ske: {}, sik: null })).toBeNull();
    expect(parsePair({ id: 'x', ske: true, sik: true, status: 'bogus' as const })).toBeNull();
    expect(parsePair({ id: 'x', publishedIds: 'bad' })).toBeNull();
    expect(parsePair({ id: 'x', publishedIds: { ske: 123 } })).toBeNull();
    expect(() => LetterPairSchema.parse(null)).toThrow();
  });

  it('parses arrays and skips invalid entries', () => {
    const mixed = parsePairs([
      { id: 'a', ske: {}, sik: {} },
      'garbage',
      { id: 'b', ske: {}, sik: {} },
      null,
    ]);
    expect(mixed).toHaveLength(2);
    expect(mixed.map((p) => p.id)).toEqual(['a', 'b']);
  });
});
