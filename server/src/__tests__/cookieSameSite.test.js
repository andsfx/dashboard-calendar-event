/**
 * SameSite cookie sesi (`normalizeSameSite` di auth.js).
 *
 * Kontrak:
 *   - 'none' DIPERTAHANKAN: produksi memang lintas situs (SPA Vercel ↔ API VPS),
 *     dan SameSite=Lax tidak mengirim cookie pada fetch lintas situs → login
 *     tampak sukses lalu semua request 401. Jangan "mengeraskan" default
 *     produksi ke lax tanpa memindahkan SPA & API ke satu site.
 *   - nilai tidak dikenal / kosong jatuh ke 'lax' (fallback aman, bukan nilai
 *     mentah dari env).
 *   - 'none' hanya sah bersama Secure (diatur cookieBase; di produksi
 *     COOKIE_SECURE default true).
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';

import { normalizeSameSite } from '../auth.js';

describe('normalizeSameSite', () => {
  it('mempertahankan three nilai sah, termasuk none untuk produksi lintas situs', () => {
    expect(normalizeSameSite('none')).toBe('none');
    expect(normalizeSameSite('lax')).toBe('lax');
    expect(normalizeSameSite('strict')).toBe('strict');
  });

  it('case-insensitive dan memangkas spasi', () => {
    expect(normalizeSameSite('None')).toBe('none');
    expect(normalizeSameSite(' NONE ')).toBe('none');
    expect(normalizeSameSite('Lax')).toBe('lax');
  });

  it('nilai tidak dikenal jatuh ke lax, bukan diteruskan mentah', () => {
    expect(normalizeSameSite('nonsense')).toBe('lax');
    expect(normalizeSameSite('')).toBe('lax');
    expect(normalizeSameSite(undefined)).toBe('lax');
    expect(normalizeSameSite(null)).toBe('lax');
  });
});
