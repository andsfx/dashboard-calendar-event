/**
 * Cap ukuran snapshot PDF surat (`createLetter`/`updateLetter`): pdfBase64
 * maksimal 2 MB per dokumen. PDF SKE/SIK normal hanya ± 30 KB, jadi batas ini
 * murni menolak payload raksasa yang membengkakkan tabel generated_letters dan
 * respons API. Pesan cap wajib berbahasa Indonesia karena tampil ke user.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';

import { LETTER_PDF_BASE64_MAX, validateAction } from '../schemas.js';

const TWO_MB = 2 * 1024 * 1024;

const LETTER_DATA = { nomorSurat: '042/MMB/MKT.MC/XI/2026', docType: 'ske' };

function createBody(pdfBase64) {
  return { action: 'createLetter', letterData: LETTER_DATA, pdfBase64 };
}

function updateBody(pdfBase64) {
  return { action: 'updateLetter', id: 'ltr_1', updates: { pdfBase64 } };
}

describe('LETTER_PDF_BASE64_MAX — cap 2 MB per dokumen', () => {
  it('batasnya tepat 2 MB (2097152 byte), bukan 2.5 MB warisan', () => {
    expect(LETTER_PDF_BASE64_MAX).toBe(TWO_MB);
    expect(LETTER_PDF_BASE64_MAX).toBe(2_097_152);
  });

  it.each([
    ['createLetter', createBody],
    ['updateLetter', updateBody],
  ])('%s menerima pdfBase64 tepat di batas', (action, body) => {
    expect(validateAction(body('a'.repeat(TWO_MB))).ok).toBe(true);
  });

  it.each([
    ['createLetter', createBody],
    ['updateLetter', updateBody],
  ])('%s menolak pdfBase64 satu byte di atas batas dengan pesan Indonesia', (action, body) => {
    const result = validateAction(body('a'.repeat(TWO_MB + 1)));
    expect(result.ok).toBe(false);
    expect(result.error).toContain('pdfBase64');
    expect(result.error).toContain('PDF surat terlalu besar. Maksimal 2 MB per dokumen.');
  });

  it.each([
    ['createLetter', createBody],
    ['updateLetter', updateBody],
  ])('%s menerima pdfBase64 kosong/null (surat boleh disimpan tanpa snapshot)', (action, body) => {
    expect(validateAction(body(undefined)).ok).toBe(true);
    expect(validateAction(body(null)).ok).toBe(true);
    expect(validateAction(body('')).ok).toBe(true);
  });

  it('letterData tetap wajib pada createLetter meski pdfBase64 opsional', () => {
    const result = validateAction({ action: 'createLetter', pdfBase64: 'abc' });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('letterData');
  });
});
