import { describe, expect, it } from 'vitest';
import { exportBackup, importBackup } from '../backup';
import type { LetterPair } from '../schema';

const now = new Date('2026-11-08T00:00:00Z').toISOString();

function pair(overrides: Partial<LetterPair> = {}): LetterPair {
  return {
    id: 'evt_1',
    title: 'Test',
    ske: { nomorSurat: '041/MMB/VII/2026' },
    sik: { nomorSurat: '041A/MMB/MKT.SIKI/VII/2026' },
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('exportBackup', () => {
  it('wraps pairs in a versioned document container', () => {
    const exported = exportBackup([pair()]);
    expect(exported).toEqual({
      version: 1,
      exportedAt: expect.any(String),
      documents: [pair()],
    });
  });
});

describe('importBackup', () => {
  const current = [pair({ id: 'current' })];

  it('merges incoming pairs by id without duplicates', () => {
    const { merged, added, skipped } = importBackup({ documents: [pair({ id: 'new' })] }, current);
    expect(merged).toHaveLength(2);
    expect(merged.map((p) => p.id)).toEqual(['current', 'new']);
    expect(added).toBe(1);
    expect(skipped).toBe(0);
  });

  it('skips duplicates already present', () => {
    const { merged, added, skipped } = importBackup({ documents: [pair({ id: 'current' })] }, current);
    expect(merged).toHaveLength(1);
    expect(added).toBe(0);
    expect(skipped).toBe(0);
  });

  it('merges incoming pairs when given a direct array of pairs', () => {
    const { merged, added, skipped } = importBackup([pair({ id: 'arr_1' })], current);
    expect(merged.map((p) => p.id)).toEqual(['current', 'arr_1']);
    expect(added).toBe(1);
    expect(skipped).toBe(0);
  });

  it('throws a clear Indonesian error for malformed JSON, primitives, null, or objects without documents array (P2-8a)', () => {
    expect(() => importBackup('not-json', current)).toThrow(/JSON tidak valid/i);
    expect(() => importBackup(null, current)).toThrow(/Format berkas cadangan tidak valid/i);
    expect(() => importBackup(undefined, current)).toThrow(/Format berkas cadangan tidak valid/i);
    expect(() => importBackup(42, current)).toThrow(/Format berkas cadangan tidak valid/i);
    expect(() => importBackup(true, current)).toThrow(/Format berkas cadangan tidak valid/i);
    expect(() => importBackup({}, current)).toThrow(/documents/i);
    expect(() => importBackup({ documents: 'not-an-array' }, current)).toThrow(/documents/i);
    expect(() => importBackup({ documents: null }, current)).toThrow(/documents/i);
  });

  it('skips corrupt entries when mixed with valid entries, and throws Indonesian error when all non-empty entries are corrupt', () => {
    const mixed = importBackup(
      { documents: [pair({ id: 'valid_1' }), { id: 'garbage', ske: true, sik: true }, null] },
      current,
    );
    expect(mixed.merged.map((p) => p.id)).toEqual(['current', 'valid_1']);
    expect(mixed.added).toBe(1);
    expect(mixed.skipped).toBe(2);

    expect(() =>
      importBackup({ documents: [{ id: 'garbage', ske: true, sik: true }] }, current),
    ).toThrow(/Tidak ada dokumen surat yang valid/i);
  });

  it('accepts an empty backup documents array cleanly', () => {
    const empty = importBackup({ documents: [] }, current);
    expect(empty.merged).toEqual(current);
    expect(empty.added).toBe(0);
    expect(empty.skipped).toBe(0);
  });
});
