import { useCallback } from 'react';
import type { EventItem, RecurrenceRule } from '../../types';
import { createRecurringEvents, getStatus, parseDateStrLocal } from '../../utils/eventUtils';
import type { EventFormState } from './eventCrudConstants';

function dateToMeta(dateStr: string) {
  const DAY_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const MONTH_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const d = parseDateStrLocal(dateStr) || new Date();
  return {
    day: DAY_ID[d.getDay()],
    tanggal: `${d.getDate()} ${MONTH_ID[d.getMonth()]} ${d.getFullYear()}`,
    month: MONTH_ID[d.getMonth()],
  };
}

export interface EventCrudSubmitDeps {
  form: EventFormState;
  editingEvent: EventItem | null;
  areaId: string;
  visible: boolean;
  detachSeries: boolean;
  conflictEvents: EventItem[];
  overrideAck: boolean;
  onSave: (data: Partial<EventItem>, lifecycle?: 'draft' | 'published', overrideConflicts?: boolean) => Promise<boolean>;
  onSaveBatch?: (data: EventItem[], overrideConflicts?: boolean) => Promise<boolean>;
  setErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setIsSubmitting: React.Dispatch<React.SetStateAction<boolean>>;
  validate: () => Record<string, string>;
}

export function useEventCrudSubmit(deps: EventCrudSubmitDeps) {
  const {
    form, editingEvent, areaId, visible, detachSeries, conflictEvents, overrideAck,
    onSave, onSaveBatch, setErrors, setIsSubmitting, validate,
  } = deps;
  const isEdit = Boolean(editingEvent);

  return useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    // Anti double-booking: blok simpan bila ada konflik area dan belum di-override.
    // `conflictEvents` sudah mencakup semua tanggal rekuransi, bukan cuma dasar.
    if (conflictEvents.length > 0 && !overrideAck) {
      setErrors(prev => ({
        ...prev,
        areaConflict: 'Area ini sudah dipakai event lain pada tanggal tersebut. Centang izin bentrok atau ubah area/tanggal.',
      }));
      return;
    }

    const formData = form;

    // Handle recurring events
    if (formData.eventType === 'recurring' && !editingEvent) {
      const rule: RecurrenceRule = {
        frequency: formData.recurrenceFrequency,
        daysOfWeek: formData.recurrenceDaysOfWeek,
        dayOfMonth: formData.recurrenceDayOfMonth,
        interval: formData.recurrenceInterval,
        endDate: formData.recurrenceEndDate,
      };

      const template: Omit<EventItem, 'id' | 'rowIndex' | 'status' | 'dateStr' | 'day' | 'tanggal' | 'month'> = {
        jam: formData.jam,
        acara: formData.acara,
        lokasi: formData.lokasi,
        eo: formData.eo,
        pic: formData.pic,
        phone: formData.phone,
        keterangan: formData.keterangan,
        categories: formData.categories,
        category: formData.categories[0] || 'Umum',
        priority: formData.priority,
        eventModel: formData.eventModel,
        eventNominal: formData.eventNominal,
        eventModelNotes: formData.eventModelNotes,
        organizationId: formData.organizationId || undefined,
        areaId: areaId || null,
        posterUrl: formData.posterUrl || '',
      };

      const recurringEvents = createRecurringEvents(template, formData.dateStr, rule);
      if (recurringEvents.length === 0) {
        setErrors({ recurrenceEndDate: 'Tidak ada tanggal yang dihasilkan dari aturan ini' });
        return;
      }

      setIsSubmitting(true);
      try {
        if (onSaveBatch) {
          await onSaveBatch(recurringEvents, overrideAck);
        } else {
          // Fallback: save one by one
          for (const ev of recurringEvents) {
            const success = await onSave(ev, undefined, overrideAck);
            if (!success) break;
          }
        }
      } catch {
        // Kegagalan sudah dilaporkan pemanggil lewat toast; modal tetap terbuka.
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Handle single and multi_day events (existing behavior)
    // dateEnd/dayTimeSlots dikirim eksplisit (''/[]) saat non-multi-day
    // agar mapper menulis NULL/empty ke DB — undefined di-skip mapper
    // dan nilai lama bertahan (bug: rangkaian tidak bisa diubah ke biasa).
    // Keanggotaan series reguler (is_recurring/recurrence_group_id) tidak pernah
    // diubah secara diam-diam oleh edit biasa: pertahankan nilai event asli
    // (idempotent). Detach hanya terjadi bila user mencentang "Lepas dari
    // series" ATAU mengubah tipe ke rangkaian acara (multi-day dan recurring
    // mutually exclusive) — kirim eksplisit false/'' agar mapper menulis NULL
    // ke DB, undefined akan di-skip dan nilai lama bertahan.
    const detach = detachSeries || formData.eventType === 'multi_day';
    const seriesMembership = editingEvent?.isRecurring
      ? {
          isRecurring: !detach,
          recurrenceGroupId: detach ? '' : editingEvent.recurrenceGroupId || '',
        }
      : {};
    const normalizedFormData = {
      ...formData,
      ...seriesMembership,
      categories: formData.categories,
      category: formData.categories[0] || 'Umum',
      isMultiDay: formData.isMultiDay,
      dateEnd: formData.isMultiDay ? formData.dateEnd : '',
      dayTimeSlots: formData.isMultiDay ? formData.dayTimeSlots : [],
    };
    const meta = formData.dateStr ? dateToMeta(formData.dateStr) : { day: '', tanggal: '', month: '' };
    // Status lifecycle = kebalikan switch visibilitas (bukan menebak dari
    // status lama), supaya payload jujur: sembunyikan → 'draft', tampilkan →
    // status temporal yang diturunkan dari tanggal (ADR 002).
    const finalStatus = visible
      ? getStatus(
          formData.dateStr,
          formData.jam || '',
          normalizedFormData.dateEnd,
          normalizedFormData.dayTimeSlots,
        )
      : 'draft';

    setIsSubmitting(true);
    try {
      // Arah visibilitas eksplisit (bukan disimpulkan dari finalStatus), dan
      // dikirim dalam SATU request bersama perubahan field: kalau gagal, tidak
      // ada perubahan separuh dan modal tetap terbuka.
      const wasVisible = editingEvent ? editingEvent.status !== 'draft' : true;
      const lifecycle: 'draft' | 'published' | undefined = isEdit && wasVisible !== visible
        ? (visible ? 'published' : 'draft')
        : undefined;
      await onSave({
        ...(editingEvent ? { id: editingEvent.id, rowIndex: editingEvent.rowIndex } : {}),
        ...normalizedFormData,
        ...meta,
        status: finalStatus,
        areaId: areaId || null,
      }, lifecycle, overrideAck);
    } catch {
      // Kegagalan sudah dilaporkan pemanggil lewat toast; modal tetap terbuka.
    } finally {
      setIsSubmitting(false);
    }
  }, [form, editingEvent, areaId, visible, detachSeries, conflictEvents, overrideAck, onSave, onSaveBatch, setErrors, setIsSubmitting, validate]);
}
