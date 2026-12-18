import { describe, expect, it } from 'vitest';
import type { EventItem } from '../../types';
import { findAreaConflicts } from '../areaConflict';

function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: 'ev_1',
    rowIndex: 0,
    dateStr: '2026-08-10',
    day: 'Senin',
    tanggal: '10 Agustus 2026',
    jam: '10:00 - 21:00',
    acara: 'Bazar',
    lokasi: 'Atrium Utama',
    areaId: 'area_atrium',
    eo: 'EO',
    pic: 'Budi',
    phone: '081234567890',
    keterangan: '',
    month: 'Agustus',
    status: 'upcoming',
    category: 'Bazaar',
    categories: ['Bazaar'],
    priority: 'medium',
    eventModel: '',
    eventNominal: '',
    eventModelNotes: '',
    sourceDraftId: '',
    ...overrides,
  };
}

describe('findAreaConflicts (P1-22)', () => {
  it('mengabaikan event berstatus draft agar selaras dengan server areaConflict.js', () => {
    const events = [
      makeEvent({ id: 'ev_draft', status: 'draft', acara: 'Draft Tersembunyi' }),
      makeEvent({ id: 'ev_pub', status: 'upcoming', acara: 'Event Terbit' }),
    ];
    const conflicts = findAreaConflicts('area_atrium', '2026-08-10', undefined, undefined, events);
    expect(conflicts.map(c => c.id)).toEqual(['ev_pub']);
  });
});
