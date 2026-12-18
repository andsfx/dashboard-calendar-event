// TypeScript · Pure validation schema for one local saved letter PAIR (SKE + SIK).
// Zero runtime dependency on `zod` so `zod` never enters the client bundle.

export interface LetterPair {
  id: string;
  eventId?: string;
  title: string;
  ske: Record<string, unknown>;
  sik: Record<string, unknown>;
  status: 'draft' | 'published';
  createdAt: string;
  updatedAt: string;
  publishedIds?: { ske?: string; sik?: string };
}

export type SafeParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: Error };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeParseLetterPair(value: unknown): SafeParseResult<LetterPair> {
  if (!isPlainRecord(value)) {
    return { success: false, error: new Error('Pasangan surat harus berupa objek.') };
  }

  const rawId = value['id'];
  if (typeof rawId !== 'string' || rawId.length < 1) {
    return { success: false, error: new Error('ID pasangan surat wajib diisi.') };
  }

  const rawEventId = value['eventId'];
  if (rawEventId !== undefined && typeof rawEventId !== 'string') {
    return { success: false, error: new Error('eventId harus berupa teks.') };
  }

  const rawTitle = value['title'];
  if (rawTitle !== undefined && typeof rawTitle !== 'string') {
    return { success: false, error: new Error('Judul surat harus berupa teks.') };
  }

  const rawSke = value['ske'];
  if (rawSke !== undefined && !isPlainRecord(rawSke)) {
    return { success: false, error: new Error('Data SKE harus berupa objek.') };
  }

  const rawSik = value['sik'];
  if (rawSik !== undefined && !isPlainRecord(rawSik)) {
    return { success: false, error: new Error('Data SIK harus berupa objek.') };
  }

  const rawStatus = value['status'];
  if (rawStatus !== undefined && rawStatus !== 'draft' && rawStatus !== 'published') {
    return { success: false, error: new Error('Status surat harus draft atau published.') };
  }

  const rawCreatedAt = value['createdAt'];
  if (rawCreatedAt !== undefined && typeof rawCreatedAt !== 'string') {
    return { success: false, error: new Error('createdAt harus berupa teks ISO.') };
  }

  const rawUpdatedAt = value['updatedAt'];
  if (rawUpdatedAt !== undefined && typeof rawUpdatedAt !== 'string') {
    return { success: false, error: new Error('updatedAt harus berupa teks ISO.') };
  }

  const rawPublishedIds = value['publishedIds'];
  let publishedIds: { ske?: string; sik?: string } | undefined;
  if (rawPublishedIds !== undefined) {
    if (!isPlainRecord(rawPublishedIds)) {
      return { success: false, error: new Error('publishedIds harus berupa objek.') };
    }
    const pubSke = rawPublishedIds['ske'];
    const pubSik = rawPublishedIds['sik'];
    if (pubSke !== undefined && typeof pubSke !== 'string') {
      return { success: false, error: new Error('publishedIds.ske harus berupa teks.') };
    }
    if (pubSik !== undefined && typeof pubSik !== 'string') {
      return { success: false, error: new Error('publishedIds.sik harus berupa teks.') };
    }
    publishedIds = {
      ...(pubSke !== undefined ? { ske: pubSke } : {}),
      ...(pubSik !== undefined ? { sik: pubSik } : {}),
    };
  }

  const nowIso = () => new Date().toISOString();
  const data: LetterPair = {
    id: rawId,
    ...(rawEventId !== undefined ? { eventId: rawEventId } : {}),
    title: rawTitle ?? '',
    ske: rawSke ? { ...rawSke } : {},
    sik: rawSik ? { ...rawSik } : {},
    status: rawStatus ?? 'draft',
    createdAt: rawCreatedAt ?? nowIso(),
    updatedAt: rawUpdatedAt ?? nowIso(),
    ...(publishedIds !== undefined ? { publishedIds } : {}),
  };

  return { success: true, data };
}

export const LetterPairSchema = {
  safeParse: safeParseLetterPair,
  parse(value: unknown): LetterPair {
    const result = safeParseLetterPair(value);
    if (!result.success) throw result.error;
    return result.data;
  },
};

export function parsePair(value: unknown): LetterPair | null {
  const result = LetterPairSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function parsePairs(value: unknown): LetterPair[] {
  if (!Array.isArray(value)) return [];
  const out: LetterPair[] = [];
  for (const item of value) {
    const parsed = parsePair(item);
    if (parsed) out.push(parsed);
  }
  return out;
}
