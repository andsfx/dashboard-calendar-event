import { EventItem, EventStatus, DayTimeSlot, RecurrenceRule } from '../types';
import { DEFAULT_EVENT_CATEGORY, type EventCategory } from '../constants/eventCategories';

export const STATUS_ORDER: Record<EventStatus, number> = {
  draft:    0,
  ongoing:  1,
  upcoming: 2,
  past:     3,
};

export const STATUS_LABEL: Record<EventStatus, string> = {
  draft:    'Internal',
  ongoing:  'Berlangsung',
  upcoming: 'Mendatang',
  past:     'Selesai',
};

export const STATUS_COLOR: Record<EventStatus, string> = {
  draft:    'slate',
  ongoing:  'emerald',
  upcoming: 'amber',
  past:     'slate',
};

// Data-viz series only — not brand chrome. Metmal tosca.
const COLOR_BY_CATEGORY: Record<EventCategory, string> = {
  Bazaar:     '#00918e', // brand tosca
  Festival:   '#f59e0b',
  Workshop:   '#06b6d4',
  Kompetisi:  '#f43f5e',
  Fashion:    '#ec4899',
  Seminar:    '#3b82f6',
  Pameran:    '#10b981',
  Konser:     '#e24378', // brand pink
  Sosial:     '#14b8a6',
  Seni:       '#f97316',
  Hiburan:    '#0ea5e9',
  Karir:      '#84cc16',
  Produk:     '#ef4444',
  Anak:       '#fb923c',
  Kuliner:    '#d97706',
  Olahraga:   '#22c55e',
  Teknologi:  '#0284c7',
  Kesehatan:  '#e11d48',
  Umum:       '#626b60',
};

/**
 * Kategori dari DB datang sebagai string bebas, jadi peta tetap diindeks
 * longgar; `Record<EventCategory, …>` di atas memastikan tidak ada kategori
 * yang lupa diberi warna.
 */
export const CATEGORY_COLORS: Record<string, string> = COLOR_BY_CATEGORY;

export const FALLBACK_CATEGORY_COLOR = COLOR_BY_CATEGORY[DEFAULT_EVENT_CATEGORY];

export const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export function sortEvents(events: EventItem[]): EventItem[] {
  return [...events].sort((a, b) => {
    if (STATUS_ORDER[a.status] !== STATUS_ORDER[b.status]) {
      return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    }
    if (a.status === 'past') return b.dateStr.localeCompare(a.dateStr);
    return a.dateStr.localeCompare(b.dateStr);
  });
}

function getTimeSortValue(jam: string) {
  const match = jam?.match(/(\d{1,2})[:.](\d{2})/);
  if (!match || !match[1] || !match[2]) return Number.MAX_SAFE_INTEGER;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

export function sortTableEvents(events: EventItem[]): EventItem[] {
  return [...events].sort((a, b) => {
    const aIsPast = a.status === 'past';
    const bIsPast = b.status === 'past';

    if (aIsPast !== bIsPast) {
      return aIsPast ? 1 : -1;
    }

    const dateCompare = aIsPast
      ? b.dateStr.localeCompare(a.dateStr)
      : a.dateStr.localeCompare(b.dateStr);
    if (dateCompare !== 0) return dateCompare;

    const timeCompare = getTimeSortValue(a.jam) - getTimeSortValue(b.jam);
    if (timeCompare !== 0) return timeCompare;

    return a.acara.localeCompare(b.acara);
  });
}

export function groupByDate(events: EventItem[]): Record<string, EventItem[]> {
  return events.reduce((acc, e) => {
    if (isMultiDayEvent(e)) {
      // Multi-day events muncul di setiap hari dalam range
      const dates = getDateRange(e.dateStr, e.dateEnd);
      for (const date of dates) {
        if (!acc[date]) acc[date] = [];
        const dateEvents = acc[date];
        if (dateEvents) {
          dateEvents.push(e);
        }
      }
    } else {
      if (!acc[e.dateStr]) acc[e.dateStr] = [];
      const dateEvents = acc[e.dateStr];
      if (dateEvents) {
        dateEvents.push(e);
      }
    }
    return acc;
  }, {} as Record<string, EventItem[]>);
}

export function groupByStatus(events: EventItem[]): Record<EventStatus, EventItem[]> {
  return {
    draft:    events.filter(e => e.status === 'draft'),
    ongoing:  events.filter(e => e.status === 'ongoing'),
    upcoming: events.filter(e => e.status === 'upcoming'),
    past:     events.filter(e => e.status === 'past'),
  };
}

export function generateCalendarDays(year: number, month: number) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days: Array<{ day: number; dateStr: string } | null> = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    days.push({ day: d, dateStr });
  }
  return days;
}

export function createId() {
  return `ev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function parseDateStrLocal(dateStr: string) {
  if (!dateStr) return null;
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!year || !month || !day) return null;

  const date = new Date(year, month - 1, day);
  if (
    Number.isNaN(date.getTime())
    || date.getFullYear() !== year
    || date.getMonth() !== month - 1
    || date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

// ===== MULTI-DAY EVENT HELPERS =====

export function isMultiDayEvent(event: EventItem): boolean {
  return !!(event.dateEnd && event.dateEnd !== event.dateStr);
}

export function getEventDuration(dateStr: string, dateEnd?: string): number {
  if (!dateEnd || dateEnd === dateStr) return 1;
  const start = parseDateStrLocal(dateStr);
  const end = parseDateStrLocal(dateEnd);
  if (!start || !end) return 1;
  return Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

export function getDateRange(dateStr: string, dateEnd?: string): string[] {
  if (!dateEnd || dateEnd === dateStr) return [dateStr];
  const dates: string[] = [];
  const start = parseDateStrLocal(dateStr);
  const end = parseDateStrLocal(dateEnd);
  if (!start || !end) return [dateStr];
  
  let current = new Date(start);
  while (current <= end) {
    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, '0');
    const day = String(current.getDate()).padStart(2, '0');
    dates.push(`${year}-${month}-${day}`);
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

export function formatDateRange(dateStr: string, dateEnd?: string): string {
  if (!dateEnd || dateEnd === dateStr) {
    // Single day
    const date = parseDateStrLocal(dateStr);
    if (!date) return dateStr;
    const day = date.getDate();
    const month = MONTH_NAMES[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
  }
  
  const start = parseDateStrLocal(dateStr);
  const end = parseDateStrLocal(dateEnd);
  if (!start || !end) return dateStr;
  
  const startDay = start.getDate();
  const startMonth = MONTH_NAMES[start.getMonth()];
  const startYear = start.getFullYear();
  
  const endDay = end.getDate();
  const endMonth = MONTH_NAMES[end.getMonth()];
  const endYear = end.getFullYear();
  
  // Sama bulan dan tahun
  if (start.getMonth() === end.getMonth() && startYear === endYear) {
    return `${startDay}-${endDay} ${startMonth} ${startYear}`;
  }
  
  // Beda bulan atau tahun
  return `${startDay} ${startMonth} ${startYear} - ${endDay} ${endMonth} ${endYear}`;
}

export function getJamForDate(event: EventItem, dateStr: string): string {
  if (!event.dayTimeSlots || event.dayTimeSlots.length === 0) {
    return event.jam || '';
  }
  const slot = event.dayTimeSlots.find(s => s.date === dateStr);
  return slot?.jam || event.jam || '';
}

export function getMultiDayJamDisplay(event: EventItem): string {
  if (!isMultiDayEvent(event) || !event.dayTimeSlots || event.dayTimeSlots.length === 0) {
    return event.jam || '';
  }
  
  const duration = getEventDuration(event.dateStr, event.dateEnd);
  const slots = event.dayTimeSlots.filter(s => s.jam);
  
  if (slots.length === 0) return '';
  
  const firstSlot = slots[0];
  if (!firstSlot) return '';
  
  // Cek apakah semua jam sama
  const allSame = slots.every(s => s.jam === firstSlot.jam);
  
  if (allSame) {
    return `${firstSlot.jam} (setiap hari)`;
  }
  
  // Jam berbeda: tampilkan hari pertama dan terakhir
  const firstJam = firstSlot.jam;
  const lastSlot = slots[slots.length - 1];
  const lastJam = lastSlot?.jam;
  if (!lastJam) return `Hari 1: ${firstJam}`;
  return `Hari 1: ${firstJam} · Hari ${duration}: ${lastJam}`;
}

export function getMultiDayEventsForDate(events: EventItem[], dateStr: string): EventItem[] {
  return events.filter(e => {
    if (!isMultiDayEvent(e)) return false;
    const range = getDateRange(e.dateStr, e.dateEnd);
    return range.includes(dateStr);
  });
}

export function getSingleDayEventsForDate(events: EventItem[], dateStr: string): EventItem[] {
  return events.filter(e => {
    if (isMultiDayEvent(e)) return false;
    return e.dateStr === dateStr;
  });
}

// ===== END MULTI-DAY EVENT HELPERS =====


/**
 * Canonical Event operational status from dates (ADR 002 / SPEC §3.3).
 * `draft` is never returned — callers preserve internal draft flag separately.
 * Optional `now` for tests; multi-day last-day uses jam/end time when parseable.
 */
export function getStatus(
  dateStr: string,
  jam: string,
  dateEnd?: string,
  dayTimeSlots?: DayTimeSlot[],
  now: Date = new Date(),
): Exclude<EventStatus, 'draft'> {
  if (!dateStr) return 'upcoming';

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const startDate = parseDateStrLocal(dateStr);
  if (!startDate) return 'upcoming';

  // Multi-day event
  if (dateEnd && dateEnd !== dateStr) {
    const endDate = parseDateStrLocal(dateEnd);
    if (!endDate) return 'upcoming';

    const startTarget = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const endTarget = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());

    if (today > endTarget) return 'past';
    if (today < startTarget) return 'upcoming';

    // On the last day, check end time
    if (today.getTime() === endTarget.getTime()) {
      const lastDayJam = dayTimeSlots?.find(s => s.date === dateEnd)?.jam || jam;
      if (lastDayJam) {
        try {
          const endMatch = lastDayJam.match(/[-–]\s*(\d{1,2})[:.](\d{2})/);
          if (endMatch && endMatch[1] && endMatch[2]) {
            const endHour = parseInt(endMatch[1], 10);
            const endMin = parseInt(endMatch[2], 10);
            const endTime = new Date(now);
            endTime.setHours(endHour, endMin, 0);
            if (now > endTime) return 'past';
          }
        } catch (e) {
          console.error('Error parsing end time for multi-day event:', e);
        }
      }
    }

    return 'ongoing';
  }

  // Single-day event
  const target = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

  if (target > today) return 'upcoming';
  if (target < today) return 'past';

  // Same day - check time range when parseable
  if (!jam) return 'ongoing';

  try {
    const normalized = jam.trim().replace(/\./g, ':');
    const rangeMatch = /^([01]?\d|2[0-3]):([0-5]\d)\s*[-–]\s*([01]?\d|2[0-3]):([0-5]\d)$/.exec(normalized);
    if (rangeMatch && rangeMatch[1] && rangeMatch[2] && rangeMatch[3] && rangeMatch[4]) {
      const startTime = new Date(today);
      startTime.setHours(parseInt(rangeMatch[1], 10), parseInt(rangeMatch[2], 10), 0);
      const endTime = new Date(today);
      endTime.setHours(parseInt(rangeMatch[3], 10), parseInt(rangeMatch[4], 10), 0);

      if (now >= startTime && now <= endTime) return 'ongoing';
      if (now < startTime) return 'upcoming';
      return 'past';
    }

    // Unparseable jam on same day → ongoing (date-only fallback)
    return 'ongoing';
  } catch (e) {
    console.error('Error parsing time for status:', e);
  }

  return 'ongoing';
}

export function recalculateStatuses(events: EventItem[]): EventItem[] {
  return events.map(e => ({
    ...e,
    status: e.status === 'draft' ? 'draft' : getStatus(e.dateStr, e.jam, e.dateEnd, e.dayTimeSlots),
  }));
}

// ===== RECURRING EVENT HELPERS =====

export function isRecurringEvent(event: EventItem): boolean {
  return event.isRecurring === true;
}

export function getRecurringSeries(events: EventItem[], groupId: string): EventItem[] {
  if (!groupId) return [];
  return events.filter(e => e.recurrenceGroupId === groupId);
}

export const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/**
 * Pilih satu kemunculan yang mewakili rangkaian reguler untuk tampilan
 * ringkas: utamakan yang sedang berlangsung, lalu yang akan datang paling
 * awal, lalu kemunculan paling awal (tie-break: id) agar deterministik.
 */
function pickSeriesRepresentative(members: EventItem[]): EventItem | null {
  const sorted = [...members].sort(
    (a, b) => a.dateStr.localeCompare(b.dateStr) || a.id.localeCompare(b.id),
  );
  return (
    sorted.find(e => e.status === 'ongoing') ??
    sorted.find(e => e.status === 'upcoming') ??
    sorted[0] ??
    null
  );
}

/**
 * Rangkum rangkaian reguler (berbagi `recurrenceGroupId`) menjadi satu entri
 * per seri supaya jadwal publik tidak membanjir dengan kartu per kemunculan.
 * Wakil seri diletakkan pada indeks kemunculan pertamanya sehingga urutan
 * input (termasuk daftar terurut tanggal) tetap terjaga.
 */
export function collapseRecurringSeries(events: EventItem[]): EventItem[] {
  const groups = new Map<string, EventItem[]>();
  for (const ev of events) {
    const isSeries = ev.isRecurring === true && !!ev.recurrenceGroupId;
    if (!isSeries) continue;
    const group = groups.get(ev.recurrenceGroupId!);
    if (group) group.push(ev);
    else groups.set(ev.recurrenceGroupId!, [ev]);
  }

  const repFor = new Map<string, EventItem | null>();
  for (const [gid, members] of groups) {
    repFor.set(gid, pickSeriesRepresentative(members));
  }

  const emitted = new Set<string>();
  const result: EventItem[] = [];
  for (const ev of events) {
    const isSeries = ev.isRecurring === true && !!ev.recurrenceGroupId;
    if (!isSeries) {
      result.push(ev);
      continue;
    }
    const gid = ev.recurrenceGroupId!;
    if (emitted.has(gid)) continue;
    emitted.add(gid);
    const rep = repFor.get(gid);
    if (rep) result.push(rep);
  }
  return result;
}

/**
 * Label jadwal untuk kartu rangkaian reguler, mis. "Setiap hari Selasa".
 * Nama hari diturunkan dari `dateStr` lebih dulu; `day` tersimpan hanya fallback
 * karena bisa basi saat jadwal seri dipindah (audit A-11).
 */
export function recurringScheduleLabel(event: EventItem): string {
  const derived = parseDateStrLocal(event.dateStr);
  const dayName = derived ? DAY_NAMES[derived.getDay()] : event.day;
  return dayName ? `Setiap hari ${dayName}` : 'Event reguler';
}

/**
 * Generate array tanggal berdasarkan recurrence rule.
 * @param startDate - tanggal mulai (ISO string "YYYY-MM-DD")
 * @param rule - recurrence rule
 * @returns array of ISO date strings
 */
export function generateRecurringDates(startDate: string, rule: RecurrenceRule): string[] {
  const start = parseDateStrLocal(startDate);
  const end = parseDateStrLocal(rule.endDate);
  if (!start || !end || end < start) return [];

  const dates: string[] = [];
  const fmtDate = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  if (rule.frequency === 'weekly' || rule.frequency === 'biweekly') {
    const daysOfWeek = rule.daysOfWeek ?? [];
    if (daysOfWeek.length === 0) return [];
    const stepWeeks = rule.frequency === 'biweekly' ? 2 : 1;

    // Cari awal minggu dari startDate (Minggu)
    const weekStart = new Date(start);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());

    let current = new Date(weekStart);
    while (current <= end) {
      for (const dow of daysOfWeek) {
        const d = new Date(current);
        d.setDate(d.getDate() + dow);
        if (d >= start && d <= end) {
          dates.push(fmtDate(d));
        }
      }
      current.setDate(current.getDate() + 7 * stepWeeks);
    }
  } else if (rule.frequency === 'monthly') {
    const dayOfMonth = rule.dayOfMonth ?? start.getDate();
    // Iterasi per bulan kalender. `Date.setMonth` pada tanggal 29/30/31
    // meluap ke bulan berikutnya (31 Feb → 3 Mar), sehingga bulan yang punya
    // tanggal tersebut bisa terlewat — atau seluruh tanggal hilang bila
    // startDate bukan di dayOfMonth.
    let year = start.getFullYear();
    let month = start.getMonth();
    while (true) {
      const candidate = new Date(year, month, dayOfMonth);
      if (candidate > end) break;
      const sameMonth = candidate.getFullYear() === year && candidate.getMonth() === month;
      if (sameMonth && candidate >= start) dates.push(fmtDate(candidate));
      month += 1;
      if (month > 11) { month = 0; year += 1; }
    }
  } else if (rule.frequency === 'custom') {
    const interval = rule.interval ?? 1;
    if (interval < 1) return [];
    let current = new Date(start);
    while (current <= end) {
      dates.push(fmtDate(current));
      current.setDate(current.getDate() + interval);
    }
  }

  return dates.sort();
}

/**
 * Generate array EventItem dari template + recurrence rule.
 * Setiap occurrence punya recurrenceGroupId yang sama.
 */
export function createRecurringEvents(
  template: Omit<EventItem, 'id' | 'rowIndex' | 'status' | 'dateStr' | 'day' | 'tanggal' | 'month'>,
  startDate: string,
  rule: RecurrenceRule,
): EventItem[] {
  const dates = generateRecurringDates(startDate, rule);
  if (dates.length === 0) return [];

  const groupId = `rg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return dates.map((dateStr, idx) => {
    const d = parseDateStrLocal(dateStr);
    if (!d) return null;

    const day = MONTH_NAMES.length > 0 ? ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'][d.getDay()] : '';
    const tanggal = `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
    const month = MONTH_NAMES[d.getMonth()];

    return {
      ...template,
      id: createId(),
      rowIndex: idx,
      dateStr,
      day,
      tanggal,
      month,
      status: getStatus(dateStr, template.jam) as EventStatus,
      eventType: 'recurring' as const,
      recurrenceGroupId: groupId,
      isRecurring: true,
    };
  }).filter(Boolean) as EventItem[];
}

// ===== END RECURRING EVENT HELPERS =====
