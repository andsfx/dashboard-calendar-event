import { afterEach, describe, it, expect, vi } from 'vitest'
import { sortEvents, recalculateStatuses, parseDateStrLocal, generateRecurringDates, getStatus, collapseRecurringSeries, recurringScheduleLabel } from '../eventUtils'
import type { EventItem, RecurrenceRule } from '../../types'

describe('eventUtils', () => {
  describe('sortEvents', () => {
    it('sorts events by status order', () => {
      const events: EventItem[] = [
        { id: '1', status: 'past', dateStr: '2024-01-01', acara: 'Past Event' } as EventItem,
        { id: '2', status: 'ongoing', dateStr: '2024-01-15', acara: 'Ongoing Event' } as EventItem,
        { id: '3', status: 'upcoming', dateStr: '2024-02-01', acara: 'Upcoming Event' } as EventItem,
      ]
      
      const sorted = sortEvents(events)
      // Fixture di atas menjamin tiga elemen ada.
      expect(sorted[0]!.status).toBe('ongoing')
      expect(sorted[1]!.status).toBe('upcoming')
      expect(sorted[2]!.status).toBe('past')
    })

    it('sorts by date within same status', () => {
      const events: EventItem[] = [
        { id: '1', status: 'upcoming', dateStr: '2024-02-15', acara: 'Event 2' } as EventItem,
        { id: '2', status: 'upcoming', dateStr: '2024-02-01', acara: 'Event 1' } as EventItem,
      ]
      
      const sorted = sortEvents(events)
      expect(sorted[0]!.dateStr).toBe('2024-02-01')
      expect(sorted[1]!.dateStr).toBe('2024-02-15')
    })
  })

  describe('parseDateStrLocal', () => {
    it('parses valid date string', () => {
      const date = parseDateStrLocal('2024-01-15')
      expect(date).toBeInstanceOf(Date)
      expect(date?.getFullYear()).toBe(2024)
      expect(date?.getMonth()).toBe(0) // January is 0
      expect(date?.getDate()).toBe(15)
    })

    it('returns null for invalid date', () => {
      expect(parseDateStrLocal('invalid')).toBeNull()
      expect(parseDateStrLocal('')).toBeNull()
    })
  })

  describe('recalculateStatuses', () => {
    it('marks past events correctly', () => {
      const events: EventItem[] = [
        { id: '1', dateStr: '2020-01-01', status: 'upcoming', acara: 'Old Event' } as EventItem,
      ]
      
      const updated = recalculateStatuses(events)
      expect(updated[0]!.status).toBe('past')
    })

    it('preserves draft status', () => {
      const events: EventItem[] = [
        { id: '1', dateStr: '2024-01-01', status: 'draft', acara: 'Draft Event' } as EventItem,
      ]
      
      const updated = recalculateStatuses(events)
      expect(updated[0]!.status).toBe('draft')
    })
  })

  describe('generateRecurringDates', () => {
    it('generates weekly recurring dates', () => {
      const rule: RecurrenceRule = {
        frequency: 'weekly',
        daysOfWeek: [1], // Monday
        dayOfMonth: 1,
        interval: 1,
        endDate: '2024-02-15',
      }
      
      const dates = generateRecurringDates('2024-01-15', rule)
      expect(dates.length).toBeGreaterThan(0)
      expect(dates[0]).toBe('2024-01-15')
    })

    it('generates monthly recurring dates', () => {
      const rule: RecurrenceRule = {
        frequency: 'monthly',
        daysOfWeek: [],
        dayOfMonth: 15,
        interval: 1,
        endDate: '2024-04-15',
      }
      
      const dates = generateRecurringDates('2024-01-15', rule)
      expect(dates.length).toBe(4) // Jan, Feb, Mar, Apr
    })

    it('returns empty array for invalid dates', () => {
      const rule: RecurrenceRule = {
        frequency: 'weekly',
        daysOfWeek: [1],
        dayOfMonth: 1,
        interval: 1,
        endDate: '2024-01-01',
      }
      
      const dates = generateRecurringDates('2024-02-01', rule)
      expect(dates).toEqual([])
    })
  })

  describe('getStatus - multi-day events', () => {
    // vi.setSystemTime mengubah Date global; tanpa restore di afterEach (bukan
    // hanya di akhir tes), satu assertion gagal membuat tes berikutnya
    // berjalan pada waktu palsu 3 Mei 2026.
    afterEach(() => {
      vi.useRealTimers()
    })
    it('marks multi-day event as past after end time on last day', () => {
      // Mock current time: 3 Mei 2026, 18:00 (6 PM)
      const mockDate = new Date('2026-05-03T18:00:00+07:00')
      vi.setSystemTime(mockDate)
      
      // Event: 2-3 Mei, jam 10.00-17.00
      const status = getStatus('2026-05-02', '10.00 - 17.00', '2026-05-03')
      expect(status).toBe('past')
      
      vi.useRealTimers()
    })

    it('marks multi-day event as ongoing during end time on last day', () => {
      // Mock current time: 3 Mei 2026, 15:00 (3 PM)
      const mockDate = new Date('2026-05-03T15:00:00+07:00')
      vi.setSystemTime(mockDate)
      
      // Event: 2-3 Mei, jam 10.00-17.00
      const status = getStatus('2026-05-02', '10.00 - 17.00', '2026-05-03')
      expect(status).toBe('ongoing')
      
      vi.useRealTimers()
    })

    it('marks multi-day event as ongoing on middle days', () => {
      // Mock current time: 3 Mei 2026, 12:00
      const mockDate = new Date('2026-05-03T12:00:00+07:00')
      vi.setSystemTime(mockDate)
      
      // Event: 2-4 Mei, jam 10.00-17.00
      const status = getStatus('2026-05-02', '10.00 - 17.00', '2026-05-04')
      expect(status).toBe('ongoing')
      
      vi.useRealTimers()
    })

    it('marks multi-day event as past after end date', () => {
      // Mock current time: 5 Mei 2026
      const mockDate = new Date('2026-05-05T10:00:00+07:00')
      vi.setSystemTime(mockDate)
      
      // Event: 2-3 Mei
      const status = getStatus('2026-05-02', '10.00 - 17.00', '2026-05-03')
      expect(status).toBe('past')
      
      vi.useRealTimers()
    })

    it('marks multi-day event as upcoming before start date', () => {
      // Mock current time: 1 Mei 2026
      const mockDate = new Date('2026-05-01T10:00:00+07:00')
      vi.setSystemTime(mockDate)
      
      // Event: 2-3 Mei
      const status = getStatus('2026-05-02', '10.00 - 17.00', '2026-05-03')
      expect(status).toBe('upcoming')
      
      vi.useRealTimers()
    })
  })

  describe('collapseRecurringSeries & recurringScheduleLabel', () => {
    function ev(partial: Partial<EventItem>): EventItem {
      return {
        id: 'e', dateStr: '2026-01-01', day: 'Kamis', jam: '', acara: 'A', lokasi: '',
        eo: '', pic: '', phone: '', keterangan: '', month: '', category: 'Umum',
        categories: [], priority: 'medium', eventModel: '', eventNominal: '',
        eventModelNotes: '', status: 'upcoming',
        ...partial,
      } as EventItem
    }

    it('merangkum satu seri reguler menjadi satu entri', () => {
      const events = [
        ev({ id: 'a1', dateStr: '2026-11-03', day: 'Selasa', isRecurring: true, recurrenceGroupId: 'rg-1' }),
        ev({ id: 'a2', dateStr: '2026-11-10', day: 'Selasa', isRecurring: true, recurrenceGroupId: 'rg-1' }),
        ev({ id: 'a3', dateStr: '2026-11-17', day: 'Selasa', isRecurring: true, recurrenceGroupId: 'rg-1' }),
      ]
      const result = collapseRecurringSeries(events)
      expect(result).toHaveLength(1)
      expect(result[0]?.id).toBe('a1')
    })

    it('memilih kemunculan "berlangsung" sebagai wakil', () => {
      const events = [
        ev({ id: 'p', dateStr: '2026-10-27', isRecurring: true, recurrenceGroupId: 'rg-1', status: 'past' }),
        ev({ id: 'n', dateStr: '2026-11-03', isRecurring: true, recurrenceGroupId: 'rg-1', status: 'upcoming' }),
        ev({ id: 'o', dateStr: '2026-10-20', isRecurring: true, recurrenceGroupId: 'rg-1', status: 'ongoing' }),
      ]
      const result = collapseRecurringSeries(events)
      expect(result).toHaveLength(1)
      expect(result[0]?.id).toBe('o')
    })

    it('membiarkan event non-recurring apa adanya', () => {
      const events = [
        ev({ id: 'x', status: 'upcoming' }),
        ev({ id: 'y', status: 'ongoing' }),
      ]
      const result = collapseRecurringSeries(events)
      expect(result.map(e => e.id)).toEqual(['x', 'y'])
    })

    it('tidak merangkum isRecurring tanpa groupId', () => {
      const events = [
        ev({ id: 's1', isRecurring: true, recurrenceGroupId: '' }),
        ev({ id: 's2', isRecurring: true, recurrenceGroupId: '' }),
      ]
      expect(collapseRecurringSeries(events)).toHaveLength(2)
    })

    it('mempertahankan posisi seri pada indeks kemunculan pertamanya', () => {
      const events = [
        ev({ id: 's0', dateStr: '2026-11-01', acara: 'A' }),
        ev({ id: 'a1', dateStr: '2026-11-03', acara: 'Angklung', isRecurring: true, recurrenceGroupId: 'rg-a' }),
        ev({ id: 's1', dateStr: '2026-11-05', acara: 'B' }),
        ev({ id: 'a2', dateStr: '2026-11-10', acara: 'Angklung', isRecurring: true, recurrenceGroupId: 'rg-a' }),
      ]
      const result = collapseRecurringSeries(events)
      // Wakil seri (a1 = kemunculan tercepat) duduk di antara s0 dan s1,
      // bukan dipindah ke akhir daftar.
      expect(result.map(e => e.id)).toEqual(['s0', 'a1', 's1'])
    })

    it('recurringScheduleLabel memakai event.day bila dateStr tidak ada', () => {
      expect(recurringScheduleLabel(ev({ day: 'Selasa', dateStr: '' }))).toBe('Setiap hari Selasa')
    })

    it('recurringScheduleLabel jatuh ke dateStr bila day kosong', () => {
      // 2026-11-03 adalah hari Selasa.
      expect(recurringScheduleLabel(ev({ day: '', dateStr: '2026-11-03' }))).toBe('Setiap hari Selasa')
    })

    it('recurringScheduleLabel aman tanpa tanggal valid', () => {
      expect(recurringScheduleLabel(ev({ day: '', dateStr: 'invalid' }))).toBe('Event reguler')
    })
  })

  describe('getStatus — Asia/Jakarta & rentang lintas tengah malam (P1-22)', () => {
    it('menangani rentang lintas tengah malam seperti 22:00 - 02:00', () => {
      expect(getStatus('2026-07-12', '22:00 - 02:00', undefined, undefined, new Date('2026-07-12T21:00:00+07:00'))).toBe('upcoming')
      expect(getStatus('2026-07-12', '22:00 - 02:00', undefined, undefined, new Date('2026-07-12T23:00:00+07:00'))).toBe('ongoing')
      expect(getStatus('2026-07-12', '22:00 - 02:00', undefined, undefined, new Date('2026-07-13T01:00:00+07:00'))).toBe('ongoing')
      expect(getStatus('2026-07-12', '22:00 - 02:00', undefined, undefined, new Date('2026-07-13T02:01:00+07:00'))).toBe('past')
    })

    it('menangani event multi-hari dengan jam hari terakhir lintas tengah malam', () => {
      expect(getStatus('2026-07-11', '22:00 - 02:00', '2026-07-12', undefined, new Date('2026-07-13T01:00:00+07:00'))).toBe('ongoing')
      expect(getStatus('2026-07-11', '22:00 - 02:00', '2026-07-12', undefined, new Date('2026-07-13T02:01:00+07:00'))).toBe('past')
    })
  })
})
