// TypeScript · JSON backup export/import.

import type { LetterPair } from './schema';
import { parsePairs } from './schema';
import { downloadBlob } from '../download';

export interface BackupShape {
  version: number;
  exportedAt: string;
  documents: LetterPair[];
}

export function exportBackup(pairs: LetterPair[]): BackupShape {
  const payload: BackupShape = {
    version: 1,
    exportedAt: new Date().toISOString(),
    documents: pairs,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  downloadBlob(blob, 'letter-studio-backup.json');
  return payload;
}

function extractDocumentsList(obj: unknown): unknown[] {
  if (Array.isArray(obj)) {
    return obj;
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('Format berkas cadangan tidak valid: data harus berupa objek cadangan atau daftar dokumen.');
  }
  if (!('documents' in obj)) {
    throw new Error('Format berkas cadangan tidak valid: properti "documents" tidak ditemukan.');
  }
  const rec = obj as Record<string, unknown>;
  if (!Array.isArray(rec['documents'])) {
    throw new Error('Format berkas cadangan tidak valid: properti "documents" harus berupa daftar dokumen.');
  }
  return rec['documents'];
}

export function importBackup(jsonOrObject: unknown, currentPairs: LetterPair[]): { merged: LetterPair[]; added: number; skipped: number } {
  let obj: unknown = jsonOrObject;
  if (typeof jsonOrObject === 'string') {
    try {
      obj = JSON.parse(jsonOrObject);
    } catch {
      throw new Error('Format berkas cadangan JSON tidak valid atau rusak.');
    }
  }
  const docsRaw = extractDocumentsList(obj);
  const incoming = parsePairs(docsRaw);
  const skipped = docsRaw.length - incoming.length;
  if (docsRaw.length > 0 && incoming.length === 0) {
    throw new Error('Tidak ada dokumen surat yang valid di dalam berkas cadangan.');
  }
  const byId = new Map(currentPairs.map((p) => [p.id, p]));
  let added = 0;
  for (const p of incoming) {
    if (byId.has(p.id)) continue;
    byId.set(p.id, p);
    added++;
  }
  return { merged: Array.from(byId.values()), added, skipped };
}
