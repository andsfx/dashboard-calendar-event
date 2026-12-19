/**
 * Guard tanggal ISO pada jalur tulis Event dan Draft (A-007).
 *
 * `events.date_str` dan `draft_events.date_str` bertipe TEXT, jadi tanpa guard
 * nilai seperti '12 Juli 2026' atau tanggal mustahil '2026-02-31' lolos zod,
 * tersimpan, lalu gagal di klien (date picker / parse) atau di Postgres saat
 * dipakai sebagai DATE. Kontrak: create menolak tanggal kosong/rusak, patch
 * menolak tanggal rusak tetapi menerima field yang tidak dikirim.
 */
import { describe, expect, it } from 'vitest';
import { validateAction } from '../schemas.js';

function parseCreate(data) {
  return validateAction({ action: 'createEvent', data });
}

function parseUpdate(data) {
  return validateAction({ action: 'updateEvent', id: 'evt_1', data });
}

const BASE = { acara: 'Bazar Komunitas', date_str: '2026-07-12' };

describe('guard tanggal ISO pada createEvent/updateEvent', () => {
  it('menerima tanggal ISO yang sah', () => {
    expect(parseCreate(BASE).ok).toBe(true);
    expect(parseCreate({ ...BASE, date_end: '2026-07-14' }).ok).toBe(true);
  });

  it('menolak tanggal kosong saat create', () => {
    const r = parseCreate({ ...BASE, date_str: '' });
    expect(r.ok).toBe(false);
  });

  it('menolak format bukan YYYY-MM-DD', () => {
    for (const bad of ['12 Juli 2026', '2026/07/12', '20260712', '2026-7-2']) {
      expect(parseCreate({ ...BASE, date_str: bad }).ok, bad).toBe(false);
      expect(parseUpdate({ date_str: bad }).ok, bad).toBe(false);
    }
  });

  it('menolak tanggal yang tidak ada di kalender', () => {
    for (const bad of ['2026-02-31', '2026-13-01', '2026-04-31']) {
      expect(parseCreate({ ...BASE, date_str: bad }).ok, bad).toBe(false);
      expect(parseUpdate({ date_str: bad }).ok, bad).toBe(false);
    }
  });

  it('menolak date_end rusak juga', () => {
    expect(parseCreate({ ...BASE, date_end: '2026-02-31' }).ok).toBe(false);
    expect(parseUpdate({ date_end: '31 Desember' }).ok).toBe(false);
  });

  it('patch tanpa field tanggal tetap lolos (field tidak dikirim)', () => {
    expect(parseUpdate({ acara: 'Nama baru' }).ok).toBe(true);
  });

  it('patch boleh mengosongkan date_end', () => {
    expect(parseUpdate({ date_end: null }).ok).toBe(true);
  });
});
