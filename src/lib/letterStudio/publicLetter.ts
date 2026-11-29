// Mapper baris REST publik `/letters/:id` → `GeneratedLetter` (camelCase).
// Bundle FE tidak mengimpor modul API admin; mapper ini sengaja mandiri supaya
// viewer publik tidak menyeret `adminAction` hanya untuk konversi snake_case.

import { normalizeLetterData } from '../letterDocType';
import type { GeneratedLetter } from '../../types';

export function dbGeneratedLetterToGeneratedLetter(row: Record<string, unknown>): GeneratedLetter {
  const letterData = normalizeLetterData(row.letter_data);
  return {
    id: String(row.id ?? ''),
    eventId: typeof row.event_id === 'string' ? row.event_id : undefined,
    draftEventId: typeof row.draft_event_id === 'string' ? row.draft_event_id : undefined,
    letterData,
    pdfUrl: typeof row.pdf_url === 'string' ? row.pdf_url : undefined,
    pdfBase64: typeof row.pdf_base64 === 'string' ? row.pdf_base64 : undefined,
    docType: (row.docType === 'sik' || letterData.docType === 'sik') ? 'sik' : 'ske',
    createdAt: String(row.created_at ?? new Date().toISOString()),
    createdBy: typeof row.created_by === 'string' ? row.created_by : undefined,
    status: row.status === 'archived' || row.status === 'deleted' ? row.status : 'active',
  };
}
