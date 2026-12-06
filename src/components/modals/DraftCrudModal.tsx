import { useEffect, useMemo, useState } from 'react';
import { FileEdit, Save } from 'lucide-react';
import { DraftEventItem, DraftProgress, EventItem, EventModel, DayTimeSlot, EventType, RecurrenceRule, RecurrenceFrequency, EventArea } from '../../types';
import { createId, parseDateStrLocal, getDateRange, generateRecurringDates } from '../../utils/eventUtils';
import { fetchEventAreas } from '../../utils/domainApi';
import { findAreaConflicts } from '../../utils/areaConflict';
import { getDraftDateMeta, getDraftSuggestions, getSuggestionPlaceholder } from '../../utils/draftUtils';
import { ModalWrapper } from './ModalWrapper';
import { ModalHeader } from '../ui/ModalHeader';
import { Button } from '../shadcn/button';
import { Textarea } from '../shadcn/textarea';
import { Label } from '../shadcn/label';
import { NativeSelect, NativeSelectOption } from '../shadcn/native-select';
import { RadioGroup as RadioGroupPrimitive, RadioGroupItem } from '../shadcn/radio-group';
import { EventFormBasicFields } from '../forms/EventFormBasicFields';
import { EventFormDetailsFields } from '../forms/EventFormDetailsFields';
import { EventFormModelFields } from '../forms/EventFormModelFields';
import { MultiDayEventFields } from '../forms/MultiDayEventFields';
import { RecurringEventFields } from '../forms/RecurringEventFields';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Partial<DraftEventItem>) => Promise<boolean>;
  editingDraft: DraftEventItem | null;
  events: EventItem[];
  eventAreas: EventArea[];
  draftEvents: DraftEventItem[];
  /** Organisasi terdaftar — Draft dari pendaftaran membawa id registrasinya. */
  organizationOptions?: { id: string; name: string }[];
}

type DraftFormState = {
  dateStr: string;
  dateEnd: string;
  isMultiDay: boolean;
  dayTimeSlots: DayTimeSlot[];
  jam: string;
  acara: string;
  lokasi: string;
  eo: string;
  pic: string;
  phone: string;
  keterangan: string;
  internalNote: string;
  categories: string[];
  category: string;
  priority: 'high' | 'medium' | 'low';
  eventModel: EventModel;
  eventNominal: string;
  eventModelNotes: string;
  progress: DraftProgress;
  eventType: EventType;
  recurrenceFrequency: RecurrenceFrequency;
  recurrenceDaysOfWeek: number[];
  recurrenceDayOfMonth: number;
  recurrenceInterval: number;
  recurrenceEndDate: string;
  organizationId: string;
};

const EMPTY: DraftFormState = {
  dateStr: '',
  dateEnd: '',
  isMultiDay: false,
  dayTimeSlots: [],
  jam: '',
  acara: '',
  lokasi: '',
  eo: '',
  pic: '',
  phone: '',
  keterangan: '',
  internalNote: '',
  categories: [] as string[],
  category: '',
  priority: 'medium' as const,
  eventModel: '' as EventModel,
  eventNominal: '',
  eventModelNotes: '',
  progress: 'draft' as DraftProgress,
  eventType: 'single' as EventType,
  recurrenceFrequency: 'weekly' as RecurrenceFrequency,
  recurrenceDaysOfWeek: [] as number[],
  recurrenceDayOfMonth: 1,
  recurrenceInterval: 7,
  recurrenceEndDate: '',
  organizationId: '',
};

export function DraftCrudModal({ isOpen, onClose, onSave, editingDraft, events, eventAreas, draftEvents, organizationOptions = [] }: Props) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [areaId, setAreaId] = useState('');
  const [overrideAck, setOverrideAck] = useState(false);
  const [areaPreferenceNotice, setAreaPreferenceNotice] = useState('');
  const areaOptionsById = new Map(eventAreas.map(a => [a.id, a]));
  const [isSubmitting, setIsSubmitting] = useState(false);

  const suggestionSource = useMemo(
    () => [
      ...events.map(event => ({ jam: event.jam, lokasi: event.lokasi, eo: event.eo })),
      ...draftEvents.map(draft => ({ jam: draft.jam, lokasi: draft.lokasi, eo: draft.eo })),
    ],
    [events, draftEvents]
  );

  const jamSuggestions = getDraftSuggestions(suggestionSource, 'jam');
  const lokasiSuggestions = getDraftSuggestions(suggestionSource, 'lokasi');
  const eoSuggestions = getDraftSuggestions(suggestionSource, 'eo');

  // Konflik area untuk seluruh tanggal rekuransi, bukan hanya tanggal dasar.
  const conflictEvents = useMemo(() => {
    if (!areaId) return [];
    const excludeId = editingDraft?.id;
    if (form.eventType === 'recurring' && form.dateStr && form.recurrenceEndDate) {
      const rule: RecurrenceRule = {
        frequency: form.recurrenceFrequency,
        daysOfWeek: form.recurrenceDaysOfWeek,
        dayOfMonth: form.recurrenceDayOfMonth,
        interval: form.recurrenceInterval,
        endDate: form.recurrenceEndDate,
      };
      const seen = new Map<string, EventItem>();
      for (const dateStr of generateRecurringDates(form.dateStr, rule)) {
        for (const ev of findAreaConflicts(areaId, dateStr, undefined, excludeId, events)) {
          seen.set(ev.id, ev);
        }
      }
      return [...seen.values()];
    }
    return findAreaConflicts(areaId, form.dateStr, form.isMultiDay ? form.dateEnd || undefined : undefined, excludeId, events);
  }, [areaId, form, editingDraft, events]);

  useEffect(() => {
    if (editingDraft) {
      // Determine eventType from existing draft data
      let eventType: EventType = 'single';
      if (editingDraft.isRecurring || editingDraft.eventType === 'recurring') {
        eventType = 'recurring';
      } else if (editingDraft.isMultiDay) {
        eventType = 'multi_day';
      }

      // Draft hanya menyimpan satu tanggal, bukan aturan rekuransi penuh.
      // Pertahankan hari dan tanggal yang sudah ada agar membuka edit tidak
      // mengosongkan jadwal; pengguna bisa memperpanjang tanggal akhir.
      const draftDate = parseDateStrLocal(editingDraft.dateStr);
      const draftWeekday = draftDate?.getDay();

      setForm({
        dateStr: editingDraft.dateStr,
        dateEnd: editingDraft.dateEnd || '',
        isMultiDay: editingDraft.isMultiDay || false,
        dayTimeSlots: editingDraft.dayTimeSlots || [],
        jam: editingDraft.jam,
        acara: editingDraft.acara,
        lokasi: editingDraft.lokasi,
        eo: editingDraft.eo,
        pic: editingDraft.pic,
        phone: editingDraft.phone,
        keterangan: editingDraft.keterangan,
        internalNote: editingDraft.internalNote || '',
        categories: editingDraft.categories?.length ? editingDraft.categories : [editingDraft.category],
        category: editingDraft.category || '',
        priority: editingDraft.priority || 'medium',
        eventModel: editingDraft.eventModel || '',
        eventNominal: editingDraft.eventNominal || '',
        eventModelNotes: editingDraft.eventModelNotes || '',
        progress: editingDraft.progress,
        eventType,
        recurrenceFrequency: 'weekly',
        recurrenceDaysOfWeek: draftWeekday === undefined ? [] : [draftWeekday],
        recurrenceDayOfMonth: draftDate?.getDate() ?? 1,
        recurrenceInterval: 7,
        recurrenceEndDate: editingDraft.dateEnd || editingDraft.dateStr,
        organizationId: editingDraft.organizationId || '',
      });
    } else {
      setForm(EMPTY);
    }
    setErrors({});
    setAreaPreferenceNotice('');
    setAreaId(editingDraft?.areaId || '');
    setOverrideAck(false);
    setIsSubmitting(false);
  }, [editingDraft, isOpen]);

  // Registration preferences can outlive their area. Keep only a preference
  // that is still active; the name remains in `lokasi` as useful context.
  useEffect(() => {
    const preferredAreaId = editingDraft?.areaId;
    if (!isOpen || editingDraft?.id || !editingDraft?.organizationId || !preferredAreaId) return;
    let cancelled = false;
    fetchEventAreas().then(areas => {
      if (cancelled || areas.some(area => area.id === preferredAreaId && area.isActive)) return;
      setAreaId(current => current === preferredAreaId ? '' : current);
      setAreaPreferenceNotice('Area pilihan dari pendaftaran sudah tidak aktif. Pilih area aktif, atau lanjutkan tanpa area. Nama lokasi pilihan tetap disimpan sebagai konteks.');
    }).catch(() => {
      if (!cancelled) setAreaPreferenceNotice('Area pilihan dari pendaftaran belum dapat diverifikasi. Pilih area aktif, atau lanjutkan tanpa area.');
    });
    return () => { cancelled = true; };
  }, [isOpen, editingDraft]);

  // Persetujuan konflik hanya sah untuk area/jadwal yang dilihat saat dicentang.
  useEffect(() => {
    setOverrideAck(false);
    setErrors(prev => (prev.areaConflict ? { ...prev, areaConflict: '' } : prev));
  }, [areaId, form.dateStr, form.dateEnd, form.isMultiDay, form.eventType, form.recurrenceFrequency, form.recurrenceDaysOfWeek, form.recurrenceDayOfMonth, form.recurrenceInterval, form.recurrenceEndDate]);

  if (!isOpen) return null;

  const set = (key: string, value: string | boolean | number) => {
    setForm(prev => {
      if (key === 'eventType') {
        const nextType = value as EventType;
        if (nextType === 'single') {
          // Clear multi-day and recurring fields
          return { ...prev, eventType: nextType, isMultiDay: false, dateEnd: '', dayTimeSlots: [], recurrenceFrequency: 'weekly' as RecurrenceFrequency, recurrenceDaysOfWeek: [], recurrenceDayOfMonth: 1, recurrenceInterval: 7, recurrenceEndDate: '' };
        }
        if (nextType === 'multi_day') {
          // Clear recurring fields, set isMultiDay=true
          const dates = prev.dateStr ? getDateRange(prev.dateStr, prev.dateStr) : [];
          return { ...prev, eventType: nextType, isMultiDay: true, dayTimeSlots: dates.map(d => ({ date: d, jam: prev.jam })), recurrenceFrequency: 'weekly' as RecurrenceFrequency, recurrenceDaysOfWeek: [], recurrenceDayOfMonth: 1, recurrenceInterval: 7, recurrenceEndDate: '' };
        }
        if (nextType === 'recurring') {
          // Clear multi-day fields, set isMultiDay=false
          return { ...prev, eventType: nextType, isMultiDay: false, dateEnd: '', dayTimeSlots: [] };
        }
        return { ...prev, eventType: nextType };
      }

      if (key === 'eventModel') {
        const nextModel = value as EventModel;
        if (nextModel === 'bayar' || nextModel === 'support') {
          return { ...prev, eventModel: nextModel };
        }
        return { ...prev, eventModel: nextModel, eventNominal: '', eventModelNotes: '' };
      }
      
      if (key === 'isMultiDay') {
        const isMulti = value as boolean;
        if (!isMulti) {
          // Switching to single-day: clear multi-day fields
          return { ...prev, isMultiDay: false, dateEnd: '', dayTimeSlots: [] };
        } else {
          // Switching to multi-day: initialize dayTimeSlots
          const dates = prev.dateStr ? getDateRange(prev.dateStr, prev.dateStr) : [];
          return { ...prev, isMultiDay: true, dayTimeSlots: dates.map(d => ({ date: d, jam: prev.jam })) };
        }
      }
      
      if (key === 'dateStr' || key === 'dateEnd') {
        const newForm = { ...prev, [key]: value };
        // Auto-generate dayTimeSlots if multi-day and both dates are set
        if (newForm.isMultiDay && newForm.dateStr && newForm.dateEnd) {
          const dates = getDateRange(newForm.dateStr, newForm.dateEnd);
          newForm.dayTimeSlots = dates.map(d => {
            const existing = prev.dayTimeSlots.find(s => s.date === d);
            return existing || { date: d, jam: prev.jam };
          });
        }
        return newForm;
      }
      
      return { ...prev, [key]: value };
    });
    setErrors(prev => ({ ...prev, [key]: '' }));
  };

  const addCategory = (category: string) => {
    if (!category) return;
    setForm(prev => {
      if (prev.categories.includes(category)) return prev;
      const categories = [...prev.categories, category];
      return { ...prev, categories, category: categories[0] || 'Umum' };
    });
    setErrors(prev => ({ ...prev, categories: '' }));
  };

  const removeCategory = (category: string) => {
    setForm(prev => {
      const categories = prev.categories.filter(item => item !== category);
      return { ...prev, categories, category: categories[0] || '' };
    });
    setErrors(prev => ({ ...prev, categories: '' }));
  };

  const setDayTimeSlot = (index: number, jam: string) => {
    setForm(prev => {
      const dayTimeSlots = [...prev.dayTimeSlots];
      const slot = dayTimeSlots[index];
      if (slot) {
        dayTimeSlots[index] = { ...slot, jam };
      }
      return { ...prev, dayTimeSlots };
    });
  };

  const copyFromPreviousDay = (index: number) => {
    if (index === 0) return;
    setForm(prev => {
      const dayTimeSlots = [...prev.dayTimeSlots];
      const currentSlot = dayTimeSlots[index];
      const previousSlot = dayTimeSlots[index - 1];
      if (currentSlot && previousSlot) {
        dayTimeSlots[index] = { ...currentSlot, jam: previousSlot.jam };
      }
      return { ...prev, dayTimeSlots };
    });
  };

  const toggleDayOfWeek = (day: number) => {
    setForm(prev => {
      const days = prev.recurrenceDaysOfWeek.includes(day)
        ? prev.recurrenceDaysOfWeek.filter(d => d !== day)
        : [...prev.recurrenceDaysOfWeek, day].sort();
      return { ...prev, recurrenceDaysOfWeek: days };
    });
  };

  const validate = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.dateStr) nextErrors.dateStr = 'Tanggal wajib diisi';
    if (!form.acara.trim()) nextErrors.acara = 'Nama event wajib diisi';
    if (!form.lokasi.trim()) nextErrors.lokasi = 'Lokasi wajib diisi';
    if (!form.pic.trim()) nextErrors.pic = 'Penanggung jawab wajib diisi';
    if (!form.phone.trim()) nextErrors.phone = 'Nomor telepon wajib diisi';
    if (form.categories.length === 0) nextErrors.categories = 'Minimal pilih satu jenis acara';
    if ((form.eventModel === 'bayar' || form.eventModel === 'support') && !form.eventNominal.trim()) nextErrors.eventNominal = 'Nominal wajib diisi';
    if ((form.eventModel === 'bayar' || form.eventModel === 'support') && !form.eventModelNotes.trim()) nextErrors.eventModelNotes = 'Keterangan model event wajib diisi';
    
    // Multi-day validation
    if (form.eventType === 'multi_day') {
      if (!form.dateEnd) nextErrors.dateEnd = 'Tanggal selesai wajib diisi untuk rangkaian acara';
      if (form.dateEnd && form.dateStr && form.dateEnd < form.dateStr) {
        nextErrors.dateEnd = 'Tanggal selesai harus >= tanggal mulai';
      }
    }

    // Recurring validation
    if (form.eventType === 'recurring') {
      if (!form.recurrenceEndDate) {
        nextErrors.recurrenceEndDate = 'Tanggal akhir recurring wajib diisi';
      } else if (form.dateStr && form.recurrenceEndDate < form.dateStr) {
        nextErrors.recurrenceEndDate = 'Tanggal akhir tidak boleh sebelum tanggal mulai';
      }
      if ((form.recurrenceFrequency === 'weekly' || form.recurrenceFrequency === 'biweekly') && form.recurrenceDaysOfWeek.length === 0) {
        nextErrors.recurrenceDaysOfWeek = 'Pilih minimal 1 hari';
      }
      if (form.recurrenceFrequency === 'custom' && form.recurrenceInterval < 1) {
        nextErrors.recurrenceInterval = 'Interval minimal 1 hari';
      }
    }
    
    return nextErrors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    // Anti double-booking: blok simpan bila ada konflik area dan belum di-override
    if (conflictEvents.length > 0 && !overrideAck) {
      setErrors(prev => ({
        ...prev,
        areaConflict: 'Area ini sudah dipakai event lain pada tanggal tersebut. Centang izin bentrok atau ubah area/tanggal.',
      }));
      return;
    }

    // For recurring drafts, validate that dates would be generated
    if (form.eventType === 'recurring' && form.dateStr && form.recurrenceEndDate) {
      const rule: RecurrenceRule = {
        frequency: form.recurrenceFrequency,
        daysOfWeek: form.recurrenceDaysOfWeek,
        dayOfMonth: form.recurrenceDayOfMonth,
        interval: form.recurrenceInterval,
        endDate: form.recurrenceEndDate,
      };
      const dates = generateRecurringDates(form.dateStr, rule);
      if (dates.length === 0) {
        setErrors({ recurrenceEndDate: 'Tidak ada tanggal yang dihasilkan dari aturan ini' });
        return;
      }
    }

    // The active list may have changed while a registration prefill was open.
    if (!editingDraft?.id && editingDraft?.organizationId && areaId) {
      try {
        const activeAreas = await fetchEventAreas();
        if (!activeAreas.some(area => area.id === areaId && area.isActive)) {
          setAreaId('');
          setAreaPreferenceNotice('Area pilihan sudah tidak aktif. Pilih area aktif, atau lanjutkan tanpa area. Nama lokasi pilihan tetap disimpan sebagai konteks.');
          return;
        }
      } catch {
        setAreaPreferenceNotice('Area pilihan belum dapat diverifikasi. Pilih area aktif, atau lanjutkan tanpa area.');
        return;
      }
    }

    const meta = getDraftDateMeta(form.dateStr);
    setIsSubmitting(true);
    try {
      await onSave({
        ...(editingDraft?.id ? { id: editingDraft.id, rowIndex: editingDraft.rowIndex } : { id: createId(), rowIndex: 0 }),
        ...form,
        category: form.categories[0] || 'Umum',
        isMultiDay: form.eventType === 'multi_day',
        // eksplisit ''/[] saat non-multi-day — undefined di-skip mapper draftItemToDbRow
        // sehingga date_end/day_time_slots lama bertahan di DB (bug serupa event)
        dateEnd: form.eventType === 'multi_day' ? form.dateEnd : '',
        dayTimeSlots: form.eventType === 'multi_day' ? form.dayTimeSlots : [],
        eventType: form.eventType,
        areaId: areaId || null,
        isRecurring: form.eventType === 'recurring',
        ...meta,
        published: editingDraft?.published ?? false,
        publishedAt: editingDraft?.publishedAt || '',
        deleted: editingDraft?.deleted ?? false,
        deletedAt: editingDraft?.deletedAt || '',
      });
    } catch {
      // Kegagalan sudah dilaporkan pemanggil lewat toast; modal tetap terbuka.
    } finally {
      setIsSubmitting(false);
    }
  };

  // empty id = prefill create (e.g. dari Registration), not edit
  const isEdit = Boolean(editingDraft?.id);

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} maxWidth="max-w-3xl" ariaLabelledBy="draft-crud-title">
      <div
        className="max-h-[90vh] overflow-y-auto rounded-[var(--wf-radius-board)] border border-[var(--wf-rule)] bg-[var(--wf-board)]"
        tabIndex={-1}
      >
        <ModalHeader
          titleId="draft-crud-title"
          title={isEdit ? 'Ubah draf event' : 'Tambah draf event'}
          subtitle={isEdit && editingDraft ? `Mengubah: ${editingDraft.acara}` : 'Isi data antrian event untuk ditindaklanjuti'}
          icon={<FileEdit />}
          onClose={onClose}
          closeDisabled={isSubmitting}
          closeAriaLabel="Tutup"
        />

        <form onSubmit={handleSubmit} className="space-y-3 px-4 py-4 sm:px-6">
          <EventFormBasicFields
            dateStr={form.dateStr}
            dateEnd={form.isMultiDay ? form.dateEnd : undefined}
            editingId={editingDraft?.id}
            areaId={areaId}
            areaOptions={eventAreas.filter(a => a.isActive)}
            conflictEvents={conflictEvents}
            overrideAck={overrideAck}
            onOverrideAck={setOverrideAck}
            onAreaChange={(id, areaName) => {
              setAreaId(id);
              setAreaPreferenceNotice('');
              const prevArea = areaOptionsById.get(areaId);
              if (areaName && (!form.lokasi.trim() || (prevArea && form.lokasi.trim() === prevArea.name))) {
                set('lokasi', areaName);
              }
            }}
            jam={form.jam}
            acara={form.acara}
            lokasi={form.lokasi}
            errors={errors}
            jamSuggestions={jamSuggestions}
            lokasiSuggestions={lokasiSuggestions}
            jamPlaceholder={getSuggestionPlaceholder(jamSuggestions, '09:00 - 17:00 / 10:00 - 22:00')}
            lokasiPlaceholder={getSuggestionPlaceholder(lokasiSuggestions, 'Atrium Lt.1 / Hall A / Main Lobby')}
            onFieldChange={set}
            isDraft={true}
          />
          {areaPreferenceNotice && <p className="text-xs font-semibold text-[var(--wf-action)]" role="status">{areaPreferenceNotice}</p>}

          {/* Tipe acara */}
          <div className="space-y-2">
            <Label className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Tipe Acara</Label>
            <RadioGroupPrimitive className="flex flex-wrap gap-2" aria-label="Tipe Acara" value={form.eventType} onValueChange={(next) => set('eventType', next as EventType)}>
              {([
                { value: 'single', label: 'Acara biasa' },
                { value: 'multi_day', label: 'Rangkaian acara' },
                { value: 'recurring', label: 'Event reguler' },
              ] as const).map(opt => (
                <Label key={opt.value} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm leading-normal font-medium transition-colors ${
                  form.eventType === opt.value
                    ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]'
                    : 'border-[var(--wf-rule)] text-[var(--wf-ink-muted)] hover:bg-[var(--wf-board-2)]'
                }`}>
                  <RadioGroupItem
                    value={opt.value}
                    id={`draft-event-type-${opt.value}`}
                    aria-label={opt.label}
                  />
                  <span>{opt.label}</span>
                </Label>
              ))}
            </RadioGroupPrimitive>
          </div>

          {/* Multi-day fields */}
          {form.eventType === 'multi_day' && (
            <MultiDayEventFields
              dateEnd={form.dateEnd}
              dayTimeSlots={form.dayTimeSlots}
              errors={errors}
              jamSuggestions={jamSuggestions}
              jamPlaceholder={getSuggestionPlaceholder(jamSuggestions, '09:00 - 17:00')}
              onDateEndChange={(value) => set('dateEnd', value)}
              onDayTimeSlotChange={setDayTimeSlot}
              onCopyFromPreviousDay={copyFromPreviousDay}
              isDraft={true}
            />
          )}

          {/* Recurring fields */}
          {form.eventType === 'recurring' && (
            <RecurringEventFields
              dateStr={form.dateStr}
              jam={form.jam}
              recurrenceFrequency={form.recurrenceFrequency}
              recurrenceDaysOfWeek={form.recurrenceDaysOfWeek}
              recurrenceDayOfMonth={form.recurrenceDayOfMonth}
              recurrenceInterval={form.recurrenceInterval}
              recurrenceEndDate={form.recurrenceEndDate}
              errors={errors}
              onFieldChange={set}
              onToggleDayOfWeek={toggleDayOfWeek}
              isDraft={true}
            />
          )}

          <EventFormDetailsFields
            eo={form.eo}
            pic={form.pic}
            phone={form.phone}
            categories={form.categories}
            priority={form.priority}
            errors={errors}
            eoSuggestions={eoSuggestions}
            eoPlaceholder={getSuggestionPlaceholder(eoSuggestions, 'Internal MMB / EO Partner / Organizer Event')}
            picPlaceholder="Nama PIC event"
            phonePlaceholder="08xxxxxxxxxx"
            organizationId={form.organizationId}
            organizationOptions={organizationOptions}
            onFieldChange={set}
            onAddCategory={addCategory}
            onRemoveCategory={removeCategory}
            isDraft={true}
          />

          <EventFormModelFields
            eventModel={form.eventModel}
            eventNominal={form.eventNominal}
            eventModelNotes={form.eventModelNotes}
            errors={errors}
            onFieldChange={set}
          />

          <div>
            <Label htmlFor="draft-progress" className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Progress</Label>
            <NativeSelect
              id="draft-progress"
              value={form.progress}
              onChange={(e) => set('progress', e.target.value)}
              className="w-full"
            >
              <NativeSelectOption value="draft">Draft</NativeSelectOption>
              <NativeSelectOption value="confirm">Konfirmasi</NativeSelectOption>
              <NativeSelectOption value="cancel">Batal</NativeSelectOption>
            </NativeSelect>
          </div>
          <div>
            <Label htmlFor="draft-keterangan" className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Keterangan publik</Label>
            <Textarea
              id="draft-keterangan"
              value={form.keterangan}
              onChange={(e) => set('keterangan', e.target.value)}
              rows={2}
              placeholder="Deskripsi singkat acara yang tampil di halaman publik setelah diterbitkan"
              className="w-full"
            />
            <p className="mt-1 text-[11px] leading-5 text-[var(--wf-ink-muted)]">
              Ikut terbit ke halaman publik saat draft diterbitkan. Catatan operasional dan kebutuhan internal pakai kolom Catatan Internal di bawah.
            </p>
          </div>
          <div>
            <Label htmlFor="draft-internal-note" className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Catatan Internal</Label>
            <Textarea
              id="draft-internal-note"
              value={form.internalNote}
              onChange={(e) => set('internalNote', e.target.value)}
              rows={2}
              placeholder="Catatan admin internal, tidak ikut diterbitkan ke event utama"
              className="w-full"
            />
          </div>

          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="flex-1"
            >
              <Save className="h-4 w-4" />
              {isSubmitting ? 'Menyimpan…' : isEdit ? 'Simpan draf event' : 'Tambah draf event'}
            </Button>
          </div>
        </form>
      </div>
    </ModalWrapper>
  );
}
