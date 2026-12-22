// Deklarasi tipe untuk helper konversi nilai kolom Postgres (pgValues.js).
// Sidecar ini hanya dipakai saat file JS diimpor dari kode TypeScript (tes).

/** Nilai untuk kolom TEXT[]: array JS apa adanya, string JSON/teks dibongkar. */
export function toTextArray(value: unknown): unknown[] | null;

/** Nilai untuk kolom JSONB: string JSON dipertahankan, selain itu di-stringify. */
export function toJsonb(value: unknown): string | null;
