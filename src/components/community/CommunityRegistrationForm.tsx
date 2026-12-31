import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Send, ArrowLeft, Paperclip, FileText, X, Copy, Check, MessageCircle } from 'lucide-react';
import { fetchEventAreas, submitCommunityRegistration, uploadRegistrationAttachment } from '../../utils/domainApi';
import { ApiError } from '../../lib/rest';
import { RevealSection } from './CommunityRevealPrimitives';
import { Button } from '../shadcn/button';
import { Checkbox } from '../shadcn/checkbox';
import { Input } from '../shadcn/input';
import { Label } from '../shadcn/label';
import { NativeSelect, NativeSelectOption } from '../shadcn/native-select';
import { Textarea } from '../shadcn/textarea';
import { OrganizationTypeSelector } from './OrganizationTypeSelector';
import { TypeSpecificFields, TYPE_SPECIFIC_REQUIRED } from './TypeSpecificFields';
import { type EventArea, type OrganizationType, type RegistrationSupportNeed } from '../../types';
import { REGISTRATION_SUPPORT_OPTIONS } from '../../constants/registrationSupport';
import { ORG_TYPE_LABELS } from './organizationTypeLabels';
import { validateEmail, validatePhone, validateInstagram } from '../../utils/validation';
import { getTodayIsoWib, daysBetweenIso } from '../../utils/eventDateTime';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { MIN_RECOMMENDED_DAYS, MIN_APPLICATION_DAYS, MARCOMM_WHATSAPP } from '../../constants/sop';

const focusRing = 'ui-focus-ring';

const MAX_ORG_NAME = 120;
const MAX_CONCEPT = 1000;
const MIN_CONCEPT = 30;

interface FormData {
  organizationType: OrganizationType | '';
  organizationName: string;
  communityType: string; // kept for backward compat with community type
  pic: string;
  phone: string;
  email: string;
  instagram: string;
  description: string;
  preferredDate: string;
  preferredAreaId: string;
  supportNeeds: RegistrationSupportNeed[];
  typeSpecificData: Record<string, string | number>;
}

const INITIAL_FORM: FormData = {
  organizationType: '',
  organizationName: '',
  communityType: '',
  pic: '',
  phone: '',
  email: '',
  instagram: '',
  description: '',
  preferredDate: '',
  preferredAreaId: '',
  supportNeeds: [],
  typeSpecificData: {},
};

type SubmitErrorKind = 'network' | 'rate' | 'conflict' | 'invalid' | null;
const REGISTRATION_FIELD_NAMES: Record<string, string> = {
  preferred_area_id: 'preferredAreaId',
  preferredAreaId: 'preferredAreaId',
  support_needs: 'supportNeeds',
  supportNeeds: 'supportNeeds',
};

function validationMessage(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value;
  if (Array.isArray(value)) {
    const messages = value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()));
    return messages.length ? messages.join(' ') : undefined;
  }
  if (value && typeof value === 'object') {
    const detail = value as Record<string, unknown>;
    return validationMessage(detail.message ?? detail.error);
  }
  return undefined;
}

function registrationFieldErrors(payload?: Record<string, unknown>): Record<string, string> {
  if (!payload) return {};
  const details = payload.details ?? payload.errors ?? payload;
  const errors: Record<string, string> = {};
  if (Array.isArray(details)) {
    for (const detail of details) {
      if (!detail || typeof detail !== 'object') continue;
      const item = detail as Record<string, unknown>;
      const field = item.field ?? item.path;
      if (typeof field !== 'string') continue;
      const mappedField = REGISTRATION_FIELD_NAMES[field];
      const message = validationMessage(item.message ?? item.error);
      if (mappedField && message) errors[mappedField] = message;
    }
    return errors;
  }
  if (!details || typeof details !== 'object') return errors;
  for (const [field, value] of Object.entries(details as Record<string, unknown>)) {
    const mappedField = REGISTRATION_FIELD_NAMES[field];
    const message = validationMessage(value);
    if (mappedField && message) errors[mappedField] = message;
  }
  return errors;
}

interface RegistrationFormProps {
  areas?: EventArea[];
}

export function RegistrationForm({ areas: providedAreas }: RegistrationFormProps = {}) {
  const [searchParams] = useSearchParams();
  const initialSupportValues = searchParams.getAll('dukungan');
  const initialSupports = initialSupportValues.filter((value): value is RegistrationSupportNeed =>
    REGISTRATION_SUPPORT_OPTIONS.some(option => option.value === value),
  );
  const [form, setForm] = useState<FormData>(() => ({
    ...INITIAL_FORM,
    supportNeeds: [...new Set(initialSupports)],
  }));
  const [areas, setAreas] = useState<EventArea[]>(providedAreas ?? []);
  const [areasLoading, setAreasLoading] = useState(providedAreas === undefined);
  const [areasError, setAreasError] = useState(false);
  const [invalidAreaQuery, setInvalidAreaQuery] = useState(false);
  const [invalidSupportQuery, setInvalidSupportQuery] = useState(initialSupports.length !== initialSupportValues.length);
  const areaTouched = useRef(false);
  const initialAreaId = useRef(searchParams.get('area') || '');

  const loadAreas = useCallback(async () => {
    setAreasLoading(true);
    setAreasError(false);
    try {
      const fetched = await fetchEventAreas();
      setAreas(fetched.filter(area => area.isActive));
      const requestedAreaId = initialAreaId.current;
      if (requestedAreaId) {
        const requestedArea = fetched.find(area => area.id === requestedAreaId && area.isActive);
        if (!requestedArea) {
          setInvalidAreaQuery(true);
        } else if (!areaTouched.current) {
          setForm(current => ({ ...current, preferredAreaId: requestedArea.id }));
        }
      }
    } catch {
      setAreasError(true);
    } finally {
      setAreasLoading(false);
    }
  }, []);

  useEffect(() => {
    if (providedAreas !== undefined) {
      const active = providedAreas.filter(area => area.isActive);
      setAreas(active);
      setAreasLoading(false);
      const requestedAreaId = initialAreaId.current;
      if (requestedAreaId) {
        if (!active.some(area => area.id === requestedAreaId)) {
          setInvalidAreaQuery(true);
        } else if (!areaTouched.current) {
          setForm(current => ({ ...current, preferredAreaId: requestedAreaId }));
        }
      }
      return;
    }
    void loadAreas();
  }, [loadAreas, providedAreas]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitErrorKind, setSubmitErrorKind] = useState<SubmitErrorKind>(null);
  const [submitErrorDetail, setSubmitErrorDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [referenceCode, setReferenceCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [proposalFile, setProposalFile] = useState<File | null>(null);
  const [proposalError, setProposalError] = useState('');

  const MAX_PROPOSAL_SIZE = 20 * 1024 * 1024; // 20 MB
  const PROPOSAL_ALLOWED_TYPES = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];

  const isDirty = Boolean(
    form.organizationType ||
    form.organizationName.trim() ||
    form.pic.trim() ||
    form.phone.trim() ||
    form.email.trim() ||
    form.instagram.trim() ||
    form.description.trim() ||
    form.preferredDate ||
    form.preferredAreaId ||
    form.supportNeeds.length > 0 ||
    Object.keys(form.typeSpecificData).length > 0 ||
    proposalFile,
  );

  // Konfirmasi keluar halaman hanya selama isian belum terkirim.
  useUnsavedChangesGuard(isDirty && !submitted);

  const handleProposalChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) { setProposalFile(null); setProposalError(''); return; }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!PROPOSAL_ALLOWED_TYPES.includes(file.type) || !['pdf', 'doc', 'docx'].includes(ext)) {
      setProposalFile(null);
      setProposalError('Format file belum didukung. Unggah berkas dalam format PDF atau Word (.doc/.docx).');
      return;
    }
    if (file.size > MAX_PROPOSAL_SIZE) {
      setProposalFile(null);
      setProposalError('Ukuran file melebihi batas 20 MB. Kompres filenya dulu lalu unggah ulang ya.');
      return;
    }
    setProposalFile(file);
    setProposalError('');
  };

  const removeProposalFile = () => {
    setProposalFile(null);
    setProposalError('');
  };

  const setField = <K extends keyof FormData>(key: K, value: FormData[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setSubmitErrorKind(null);
    setSubmitErrorDetail('');
    setFieldErrors(prev => {
      if (!prev[key]) return prev;
      const updated = { ...prev };
      delete updated[key];
      return updated;
    });
  };

  const handleOrgTypeChange = (type: OrganizationType) => {
    setForm(prev => ({
      ...prev,
      organizationType: type,
      typeSpecificData: {}, // reset type-specific data when type changes
      communityType: '', // reset community type
    }));
    setSubmitErrorKind(null);
    setSubmitErrorDetail('');
    setFieldErrors(prev => {
      const updated = { ...prev };
      for (const key of Object.keys(updated)) {
        if (key.startsWith('typeSpecificData.') || key === 'organizationType') delete updated[key];
      }
      return updated;
    });
  };

  const handleTypeSpecificChange = (data: Record<string, string | number>) => {
    setForm(prev => ({ ...prev, typeSpecificData: data }));
    setSubmitErrorKind(null);
    setSubmitErrorDetail('');
    setFieldErrors(prev => {
      let changed = false;
      const updated = { ...prev };
      for (const key of Object.keys(updated)) {
        if (!key.startsWith('typeSpecificData.')) continue;
        const value = data[key.slice('typeSpecificData.'.length)];
        if (value !== undefined && String(value).trim() !== '') {
          delete updated[key];
          changed = true;
        }
      }
      return changed ? updated : prev;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const errors: Record<string, string> = {};

    if (!form.organizationType) {
      errors.organizationType = 'Pilih salah satu tipe organisasimu dulu di bagian atas ya.';
    }

    const orgName = form.organizationName.trim();
    if (!orgName) {
      errors.organizationName = 'Nama komunitas atau organisasimu wajib diisi.';
    } else if (orgName.length < 3) {
      errors.organizationName = 'Nama organisasi terlalu singkat, tulis minimal 3 karakter.';
    } else if (orgName.length > MAX_ORG_NAME) {
      errors.organizationName = `Nama organisasi maksimal ${MAX_ORG_NAME} karakter.`;
    }

    if (!form.pic.trim()) {
      errors.pic = 'Nama lengkap PIC wajib diisi supaya tim kami tahu harus menghubungi siapa.';
    } else if (form.pic.trim().length < 3) {
      errors.pic = 'Tulis nama lengkap PIC minimal 3 karakter.';
    }

    if (!form.phone.trim()) {
      errors.phone = 'Nomor WhatsApp PIC wajib diisi untuk konfirmasi hasil review.';
    } else {
      const phoneResult = validatePhone(form.phone);
      if (!phoneResult.valid) {
        errors.phone = 'Masukkan nomor WhatsApp Indonesia yang valid (contoh: 081234567890).';
      }
    }

    if (!form.email.trim()) {
      errors.email = 'Alamat email PIC wajib diisi.';
    } else {
      const emailResult = validateEmail(form.email);
      if (!emailResult.valid) {
        errors.email = 'Format email belum pas. Cek kembali tanda @ dan domainnya ya.';
      }
    }

    if (form.instagram.trim()) {
      const instagramResult = validateInstagram(form.instagram);
      if (!instagramResult.valid) {
        errors.instagram = 'Tulis username Instagram yang valid, misalnya @namakomunitas.';
      }
    }

    if (!form.preferredDate) {
      errors.preferredDate = 'Pilih rencana tanggal pelaksanaan acaramu.';
    } else {
      const todayWib = getTodayIsoWib();
      if (form.preferredDate < todayWib) {
        errors.preferredDate = 'Tanggal ini sudah terlewat. Pilih tanggal yang akan datang ya.';
      } else if (daysBetweenIso(todayWib, form.preferredDate) < MIN_APPLICATION_DAYS) {
        errors.preferredDate = 'Tanggal terlalu mepet untuk proses review. Pilih minimal 7 hari dari sekarang, atau hubungi tim via WhatsApp jika mendesak.';
      }
    }

    const concept = form.description.trim();
    if (!concept) {
      errors.description = 'Ceritakan konsep acaramu dulu supaya tim kami bisa meninjaunya.';
    } else if (concept.length < MIN_CONCEPT) {
      errors.description = 'Deskripsinya masih terlalu singkat. Tambahkan sedikit detail kegiatan (minimal 30 karakter).';
    } else if (concept.length > MAX_CONCEPT) {
      errors.description = `Deskripsi terlalu panjang (maksimal ${MAX_CONCEPT.toLocaleString('id-ID')} karakter). Ringkas poin utamanya saja ya.`;
    }

    // Field wajib per tipe organisasi: penanda `*`, atribut `required`, dan
    // pemeriksaan ini membaca TYPE_SPECIFIC_REQUIRED yang sama.
    const requiredTypeFields = form.organizationType ? TYPE_SPECIFIC_REQUIRED[form.organizationType] : [];
    for (const field of requiredTypeFields) {
      const value = form.typeSpecificData[field.key];
      if (value === undefined || String(value).trim() === '') {
        errors[`typeSpecificData.${field.key}`] = `${field.label} wajib diisi.`;
      }
    }

    if (proposalError) errors.proposalFile = proposalError;

    if (form.preferredAreaId && !areas.some(area => area.id === form.preferredAreaId && area.isActive)) {
      errors.preferredAreaId = 'Area pilihan sudah tidak tersedia. Pilih area lain atau kosongkan pilihan ini.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitErrorKind(null);
      setSubmitErrorDetail('');
      return;
    }

    setFieldErrors({});
    setSubmitErrorKind(null);
    setSubmitErrorDetail('');
    setSubmitting(true);
    setUploading(Boolean(proposalFile));

    let uploadPhase = Boolean(proposalFile);
    try {
      // Presign juga kena rate limit (10/15 menit). Jangan telan di sini:
      // biarkan ApiError naik ke pengklasifikasi di bawah agar 429 tampil
      // sebagai pesan rate limit, bukan "koneksi terganggu".
      const proposal = proposalFile ? await uploadRegistrationAttachment(proposalFile) : undefined;
      uploadPhase = false;
      setUploading(false);
      const result = await submitCommunityRegistration({
        communityName: form.organizationName,
        communityType: form.organizationType === 'community'
          ? String(form.typeSpecificData.communitySubType || '')
          : form.organizationType,
        pic: form.pic,
        phone: form.phone,
        email: form.email,
        instagram: form.instagram,
        description: form.description,
        preferredDate: form.preferredDate,
        organizationType: form.organizationType,
        organizationName: form.organizationName,
        typeSpecificData: form.typeSpecificData,
        proposalFileUrl: proposal?.fileUrl,
        proposalFileName: proposal?.fileName,
        proposalFileSize: proposal?.fileSize,
        proposalMimeType: proposal?.mimeType,
        preferredAreaId: form.preferredAreaId || null,
        supportNeeds: form.supportNeeds,

      });
      setReferenceCode(result.id || '');
      setSubmitted(true);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === '429') {
        setSubmitErrorKind('rate');
      } else if (code === '409') {
        setSubmitErrorKind('conflict');
      } else if (code === '400' || code === '422') {
        setSubmitErrorKind('invalid');
        const mappedErrors = err instanceof ApiError ? registrationFieldErrors(err.payload) : {};
        if (Object.keys(mappedErrors).length) setFieldErrors(mappedErrors);

        setSubmitErrorDetail(err instanceof ApiError ? err.message : '');
      } else {
        setSubmitErrorKind('network');
        setSubmitErrorDetail(uploadPhase
          ? 'File gagal terunggah karena koneksi terganggu. Coba unggah ulang berkasmu.'
          : '');
      }
    } finally {
      setSubmitting(false);
      setUploading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!referenceCode) return;
    try {
      await navigator.clipboard.writeText(referenceCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard bisa ditolak browser; kode tetap terbaca di layar.
    }
  };

  const resetForm = () => {
    setSubmitted(false);
    setForm({ ...INITIAL_FORM });
    setFieldErrors({});
    setSubmitErrorKind(null);
    setSubmitErrorDetail('');
    setReferenceCode('');
    setCopied(false);
    setProposalFile(null);
    setProposalError('');
  };

  if (submitted) {
    const orgType = form.organizationType as OrganizationType;
    const picName = form.pic.trim() || '';
    const orgName = form.organizationName.trim() || '';
    const waText = `Halo tim Marcomm Metmal Bekasi, saya ${picName} dari ${orgName} baru saja mengajukan acara melalui website dengan kode pengajuan ${referenceCode}. Mohon bantuannya untuk proses review ya. Terima kasih!`;
    const waUrl = `${MARCOMM_WHATSAPP.andy}?text=${encodeURIComponent(waText)}`;

    return (
      <div className="rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-5 shadow-[var(--wf-shadow)] sm:p-6 lg:p-9">
        <span className="inline-flex items-center gap-2 rounded-full bg-[var(--wf-tint)] px-3 py-1 text-xs font-bold text-[var(--wf-tint-ink)]">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Pengajuan Diterima
        </span>
        <h3 className="mt-4 text-2xl font-bold leading-tight text-[var(--wf-ink)]">
          Pengajuan acaramu sudah masuk ke tim Metmal Bekasi!
        </h3>
        <p className="mt-3 text-sm leading-7 ui-text-secondary">
          Terima kasih{form.pic.trim() ? `, ${form.pic.trim()}` : ''}. Pengajuan dari {orgName || 'organisasimu'} sudah kami terima dan masuk ke antrean review tim Marketing Communications Metropolitan Mall Bekasi.
        </p>

        {referenceCode && (
          <div className="mt-6 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--wf-ink-muted)]">Kode pengajuanmu</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board)] px-3 py-2 font-mono text-base font-bold tracking-wide text-[var(--wf-ink)]">
                {referenceCode}
              </span>
              <Button
                type="button"
                variant="ghost"
                onClick={handleCopyCode}
                className={`inline-flex h-auto min-h-11 items-center gap-2 rounded-full border border-[var(--wf-rule)] px-4 py-2 text-xs font-semibold text-[var(--wf-ink)] transition hover:bg-[var(--wf-board)]! active:translate-y-0 ${focusRing} focus-visible:ring-0`}
              >
                {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                {copied ? 'Kode tersalin!' : 'Salin kode'}
              </Button>
            </div>
            <p className="mt-2 text-xs leading-5 text-[var(--wf-ink-muted)]">
              Simpan kode ini sebagai referensi saat berdiskusi atau menanyakan progres pengajuan ke tim kami.
            </p>
          </div>
        )}

        <div className="mt-6 rounded-[var(--radius-control)] bg-[var(--wf-board-2)] p-4">
          <h4 className="text-sm font-bold text-[var(--wf-ink)]">Apa langkah selanjutnya?</h4>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-6 ui-text-secondary">
            <li>Tunggu kabar review (maks. 5 hari kerja). Tim kami meninjau konsep dan mengecek ketersediaan area pada tanggal yang kamu ajukan.</li>
            <li>Kami akan menghubungi nomor {form.phone.trim() || 'WhatsApp PIC'} untuk konfirmasi area, jadwal, dan kebutuhan teknis.</li>
            <li>Tanggal acaramu baru resmi terkunci setelah ada kesepakatan bersama dengan tim Metmal Bekasi.</li>
          </ol>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--wf-cta)] px-5 py-3 text-sm font-bold text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)] ${focusRing}`}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            Konfirmasi via WhatsApp
          </a>
          <Link
            to="/events"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--wf-accent)] hover:underline"
          >
            Intip Jadwal Event lainnya
          </Link>
        </div>
        <Button
          type="button"
          variant="ghost"
          onClick={resetForm}
          className="mt-4 inline-flex min-h-11 h-auto items-center justify-start px-0 text-sm font-semibold text-[var(--wf-ink-muted)] underline-offset-2 hover:bg-transparent hover:underline active:translate-y-0"
        >
          Ajukan acara lain
        </Button>
        <p className="sr-only">Tipe organisasi terkirim: {orgType ? ORG_TYPE_LABELS[orgType] : 'Organisasi'}.</p>
      </div>
    );
  }

  // `Input`/`Textarea` shadcn membawa tinggi bawaan (h-8); `h-auto` + padding asli
  // mempertahankan tinggi field lama.
  const inputClass = 'h-auto min-h-[50px] w-full rounded-[var(--radius-control)] border border-[var(--wf-rule-control)] bg-[var(--wf-board-2)] px-4 py-3 text-base text-[var(--wf-ink)] outline-none transition placeholder:text-[var(--wf-ink-muted)]! ui-focus-ring focus-visible:ring-0';
  const labelClass = 'mb-2 block text-sm font-semibold text-[var(--wf-ink)]';
  const hintClass = 'mt-1.5 text-xs leading-5 text-[var(--wf-ink-muted)]';

  const showForm = !!form.organizationType;
  const errorCount = Object.keys(fieldErrors).length;

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-describedby="registration-required-note"
      aria-busy={submitting}
      className="rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-5 shadow-[var(--wf-shadow)] sm:p-6 lg:p-9"
    >
      <p id="registration-required-note" className="mb-7 text-sm leading-6 text-[var(--wf-ink-muted)]">
        <span className="font-semibold text-[var(--wf-error)]" aria-hidden="true">*</span> Wajib diisi. Datamu hanya digunakan untuk proses review pengajuan dan koordinasi acara.
      </p>
      {invalidAreaQuery && <p role="alert" className="mb-5 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-3 text-sm leading-6 text-[var(--wf-ink)]">Area dari tautan tidak tersedia atau sudah tidak aktif. Pilih area aktif di bawah atau kirim tanpa preferensi area.</p>}
      {invalidSupportQuery && <p role="alert" className="mb-5 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-3 text-sm leading-6 text-[var(--wf-ink)]">Pilihan dukungan dari tautan tidak dikenali dan tidak disertakan. Silakan pilih kebutuhan dukungan yang tersedia.</p>}

      {errorCount > 0 && (
        <div
          role="alert"
          aria-live="polite"
          className="mb-5 rounded-[var(--radius-control)] border border-[var(--wf-error)] bg-[color-mix(in_srgb,var(--wf-error)_8%,white)] px-4 py-3 dark:bg-[color-mix(in_srgb,var(--wf-error)_18%,black)]"
        >
          <p className="text-sm font-bold text-[var(--wf-error)]">Ada beberapa bagian yang perlu dilengkapi dulu sebelum dikirim</p>
          <p className="mt-1 text-sm leading-6 text-[var(--wf-ink)]">
            Cek kolom yang ditandai merah di bawah ini ya, masih ada {errorCount} isian yang belum pas.
          </p>
        </div>
      )}

      {submitErrorKind && (
        <div
          role="alert"
          className="mb-5 rounded-[var(--radius-control)] border border-[var(--wf-error)] bg-[var(--wf-board-2)] px-4 py-3"
        >
          {submitErrorKind === 'network' && (
            <>
              <p className="text-sm font-bold text-[var(--wf-ink)]">Pengajuan belum berhasil terkirim</p>
              <p className="mt-1 text-sm leading-6 text-[var(--wf-ink-muted)]">
                {submitErrorDetail || 'Sepertinya koneksi ke server sedang terganggu. Tenang, isian formulirmu di halaman ini belum hilang.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <Button
                  type="submit"
                  className={`inline-flex h-auto min-h-11 items-center rounded-full bg-[var(--wf-cta)] px-4 py-2 text-sm font-bold text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]! active:translate-y-0 ${focusRing} focus-visible:ring-0`}
                >
                  Coba kirim ulang
                </Button>
                <a
                  href={MARCOMM_WHATSAPP.andy}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--wf-accent)] hover:underline"
                >
                  Hubungi tim via WhatsApp
                </a>
              </div>
            </>
          )}
          {submitErrorKind === 'rate' && (
            <>
              <p className="text-sm font-bold text-[var(--wf-ink)]">Pengajuan dikirim terlalu cepat</p>
              <p className="mt-1 text-sm leading-6 text-[var(--wf-ink-muted)]">
                Sistem mendeteksi beberapa kali pengiriman dalam waktu singkat. Tunggu sekitar 1 menit sebelum mengirim pengajuan berikutnya ya.
              </p>
              <Button
                type="button"
                onClick={() => setSubmitErrorKind(null)}
                className={`mt-3 inline-flex h-auto min-h-11 items-center rounded-full border border-[var(--wf-rule)] px-4 py-2 text-sm font-semibold text-[var(--wf-ink)] active:translate-y-0 ${focusRing}`}
              >
                Mengerti
              </Button>
            </>
          )}
          {submitErrorKind === 'conflict' && (
            <>
              <p className="text-sm font-bold text-[var(--wf-ink)]">Pengajuan serupa sudah pernah masuk</p>
              <p className="mt-1 text-sm leading-6 text-[var(--wf-ink-muted)]">
                Sudah ada pengajuan dengan email, nomor WhatsApp, dan tanggal acara yang sama. Jika ingin mengubah detail pengajuan sebelumnya, langsung hubungi tim kami lewat WhatsApp saja ya.
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <a
                  href={MARCOMM_WHATSAPP.andy}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--wf-accent)] hover:underline"
                >
                  Tanya progres via WhatsApp
                </a>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setSubmitErrorKind(null)}
                  className="inline-flex min-h-11 h-auto items-center justify-start px-0 text-sm font-semibold text-[var(--wf-ink-muted)] underline-offset-2 hover:bg-transparent hover:underline active:translate-y-0"
                >
                  Ubah data pengajuan ini
                </Button>
              </div>
            </>
          )}
          {submitErrorKind === 'invalid' && (
            <>
              <p className="text-sm font-bold text-[var(--wf-ink)]">Ada data yang belum sesuai</p>
              <p className="mt-1 text-sm leading-6 text-[var(--wf-ink-muted)]">
                {submitErrorDetail || 'Periksa kembali kolom yang ditandai, lalu kirim ulang.'}
              </p>
            </>
          )}
        </div>
      )}

      {/* @container harus di fieldset luar: container-type: inline-size di dalam <fieldset> membuat grid pilihan kolaps di Chromium. */}
      <fieldset disabled={submitting} className="@container m-0 min-w-0 border-0 p-0">
        <div role="group" aria-labelledby="registration-org-heading" className="min-w-0">
          <p id="registration-org-heading" className="font-display text-xl font-bold text-[var(--wf-ink)]">1. Tentang organisasi</p>
          <div className="mt-5">
            <OrganizationTypeSelector
              value={form.organizationType}
              onChange={handleOrgTypeChange}
              error={fieldErrors.organizationType}
            />
          </div>
        </div>

        {showForm && (
          <div role="group" aria-labelledby="registration-detail-heading" className="mt-8 min-w-0 border-t border-[var(--wf-rule)] pt-7">
            <p id="registration-detail-heading" className="font-display text-xl font-bold text-[var(--wf-ink)]">2. Detail pendaftaran</p>
            <div className="mt-5 animate-[fade-in_0.3s_ease] space-y-4">

              {/* Divider with selected type */}
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setField('organizationType', '' as OrganizationType)}
                  className="flex size-11 items-center justify-center rounded-full border border-[var(--wf-rule)] text-[var(--wf-ink-muted)] transition hover:border-[var(--wf-rule-strong)] hover:bg-transparent hover:text-[var(--wf-ink)] dark:hover:bg-transparent active:translate-y-0"
                  title="Ganti tipe"
                  aria-label="Ganti tipe organisasi"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <p className="text-xs font-semibold text-[var(--wf-tint-ink)]">
                  Pendaftaran {form.organizationType ? ORG_TYPE_LABELS[form.organizationType as OrganizationType] : ''}
                </p>
              </div>

              <div className="md:col-span-2 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] p-4">
                <h3 className="text-base font-semibold text-[var(--wf-ink)]">Preferensi area dan dukungan</h3>
                <p className="mt-1 text-sm leading-6 text-[var(--wf-ink-muted)]">Pilihan ini akan ditinjau bersama konsep acaramu. Area belum dipesan dan ketersediaannya belum dijamin. Dukungan promosi atau sponsor mengikuti hasil review, bukan dana tunai dari mall.</p>
                <div className="mt-4">
                  <Label htmlFor="reg-preferred-area" className={labelClass}>Area pilihan (opsional)</Label>
                  <NativeSelect
                    id="reg-preferred-area"
                    value={form.preferredAreaId}
                    onChange={event => {
                      areaTouched.current = true;
                      setInvalidAreaQuery(false);
                      setField('preferredAreaId', event.target.value);
                    }}
                    className="w-full [&>select]:text-base"
                    aria-invalid={Boolean(fieldErrors.preferredAreaId)}
                    aria-describedby={fieldErrors.preferredAreaId ? 'preferred-area-error' : areasError ? 'preferred-area-error' : 'preferred-area-hint'}
                  >
                    <NativeSelectOption value="">Belum memilih area</NativeSelectOption>
                    {areas.map(area => <NativeSelectOption key={area.id} value={area.id}>{area.name}</NativeSelectOption>)}
                  </NativeSelect>
                  {fieldErrors.preferredAreaId ? (
                    <p id="preferred-area-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">{fieldErrors.preferredAreaId}</p>
                  ) : areasError ? (
                    <div id="preferred-area-error" className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[var(--wf-error)]" role="alert">
                      <span>Daftar area belum bisa dimuat. Coba muat ulang sebelum memilih area.</span>
                      <Button type="button" variant="link" onClick={() => { void loadAreas(); }} className="min-h-11 px-0 text-[var(--wf-accent)]">Coba lagi</Button>
                    </div>
                  ) : (
                    <p id="preferred-area-hint" className={hintClass}>{areasLoading ? 'Memuat area aktif…' : 'Opsional. Kamu dapat mengubah atau menghapus pilihan ini.'}</p>
                  )}
                </div>
                <fieldset className="mt-5 min-w-0 border-0 p-0" aria-describedby={fieldErrors.supportNeeds ? 'support-needs-error' : 'support-needs-hint'}>
                  <legend className={labelClass}>Kebutuhan dukungan tambahan (opsional)</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {REGISTRATION_SUPPORT_OPTIONS.map(option => (
                      <Label key={option.value} htmlFor={`reg-support-${option.value}`} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board)] px-3 py-2 text-sm font-medium text-[var(--wf-ink)]">
                        <Checkbox
                          id={`reg-support-${option.value}`}
                          checked={form.supportNeeds.includes(option.value)}
                          aria-invalid={Boolean(fieldErrors.supportNeeds)}
                          onCheckedChange={checked => {
                            setInvalidSupportQuery(false);
                            const next = checked
                              ? [...form.supportNeeds, option.value]
                              : form.supportNeeds.filter(value => value !== option.value);
                            setField('supportNeeds', next);
                          }}
                        />
                        {option.label}
                      </Label>
                    ))}
                  </div>
                  {fieldErrors.supportNeeds ? (
                    <p id="support-needs-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">{fieldErrors.supportNeeds}</p>
                  ) : (
                    <p id="support-needs-hint" className={hintClass}>Bisa memilih lebih dari satu. Pilihan mengikuti hasil review tim Marcomm.</p>
                  )}
                </fieldset>
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                {/* Organization Name */}
                <div className="md:col-span-2">
                  <Label htmlFor="reg-org-name" className={labelClass}>
                    Nama komunitas / organisasi <span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                  </Label>
                  <Input
                    id="reg-org-name"
                    value={form.organizationName}
                    onChange={e => setField('organizationName', e.target.value)}
                    placeholder="Contoh: Komunitas Lari Bekasi atau BEM Fakultas Ekonomi"
                    required
                    className={inputClass}
                    aria-invalid={!!fieldErrors.organizationName}
                    aria-describedby={fieldErrors.organizationName ? 'organization-name-error' : 'organization-name-hint'}
                  />
                  {fieldErrors.organizationName ? (
                    <p id="organization-name-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                      {fieldErrors.organizationName}
                    </p>
                  ) : (
                    <p id="organization-name-hint" className={hintClass}>
                      Tulis nama resmi komunitas, sekolah, kampus, perusahaan, atau instansi.
                    </p>
                  )}
                </div>

                {/* Type-Specific Fields */}
                <TypeSpecificFields
                  orgType={form.organizationType as OrganizationType}
                  typeSpecificData={form.typeSpecificData}
                  onChange={handleTypeSpecificChange}
                  inputClass={inputClass}
                  labelClass={labelClass}
                  typeErrors={Object.fromEntries(
                    Object.entries(fieldErrors)
                      .filter(([key]) => key.startsWith('typeSpecificData.'))
                      .map(([key, message]) => [key.slice('typeSpecificData.'.length), message]),
                  )}
                />

                {/* Common Fields */}
                <div>
                  <Label htmlFor="reg-pic" className={labelClass}>Nama lengkap PIC <span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span></Label>
                  <Input
                    id="reg-pic"
                    value={form.pic}
                    onChange={e => setField('pic', e.target.value)}
                    placeholder="Contoh: Raka Pratama"
                    required
                    className={inputClass}
                    aria-invalid={!!fieldErrors.pic}
                    aria-describedby={fieldErrors.pic ? 'pic-error' : 'pic-hint'}
                  />
                  {fieldErrors.pic ? (
                    <p id="pic-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                      {fieldErrors.pic}
                    </p>
                  ) : (
                    <p id="pic-hint" className={hintClass}>
                      Penanggung jawab utama yang bisa kami hubungi untuk koordinasi jadwal.
                    </p>
                  )}
                </div>
                <div>
                  <Label htmlFor="reg-phone" className={labelClass}>Nomor WhatsApp PIC <span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span></Label>
                  <Input
                    id="reg-phone"
                    value={form.phone}
                    onChange={e => setField('phone', e.target.value)}
                    placeholder="Contoh: 081234567890"
                    type="tel"
                    autoComplete="tel"
                    required
                    className={inputClass}
                    aria-invalid={!!fieldErrors.phone}
                    aria-describedby={fieldErrors.phone ? 'phone-error' : 'phone-hint'}
                  />
                  {fieldErrors.phone ? (
                    <p id="phone-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                      {fieldErrors.phone}
                    </p>
                  ) : (
                    <p id="phone-hint" className={hintClass}>
                      Pastikan nomor aktif di WhatsApp. Kabar hasil review dikirim ke nomor ini.
                    </p>
                  )}
                </div>
                <div>
                  <Label htmlFor="reg-email" className={labelClass}>Alamat email PIC <span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span></Label>
                  <Input
                    id="reg-email"
                    value={form.email}
                    onChange={e => setField('email', e.target.value)}
                    placeholder="Contoh: raka@organisasi.id"
                    type="email"
                    autoComplete="email"
                    required
                    className={inputClass}
                    aria-invalid={!!fieldErrors.email}
                    aria-describedby={fieldErrors.email ? 'email-error' : 'email-hint'}
                  />
                  {fieldErrors.email ? (
                    <p id="email-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                      {fieldErrors.email}
                    </p>
                  ) : (
                    <p id="email-hint" className={hintClass}>
                      Digunakan untuk pengiriman salinan bukti pengajuan dan korespondensi resmi.
                    </p>
                  )}
                </div>
                <div>
                  <Label htmlFor="reg-instagram" className={labelClass}>Akun Instagram / media sosial</Label>
                  <Input
                    id="reg-instagram"
                    value={form.instagram}
                    onChange={e => setField('instagram', e.target.value)}
                    placeholder="Contoh: @komunitaslaribekasi"
                    className={inputClass}
                    aria-invalid={!!fieldErrors.instagram}
                    aria-describedby={fieldErrors.instagram ? 'instagram-error' : 'instagram-hint'}
                  />
                  {fieldErrors.instagram ? (
                    <p id="instagram-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                      {fieldErrors.instagram}
                    </p>
                  ) : (
                    <p id="instagram-hint" className={hintClass}>
                      Opsional. Membantu tim kami mengenal profil dan kegiatanmu sebelumnya.
                    </p>
                  )}
                </div>
                <div>
                  <Label htmlFor="reg-date" className={labelClass}>Rencana tanggal acara <span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span></Label>
                  <Input
                    id="reg-date"
                    type="date"
                    min={getTodayIsoWib()}
                    value={form.preferredDate}
                    onChange={e => setField('preferredDate', e.target.value)}
                    required
                    className={inputClass}
                    aria-invalid={!!fieldErrors.preferredDate}
                    aria-describedby={fieldErrors.preferredDate ? 'date-error' : 'date-hint'}
                  />
                  {fieldErrors.preferredDate ? (
                    <p id="date-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                      {fieldErrors.preferredDate}
                    </p>
                  ) : (
                    <p id="date-hint" className={hintClass}>
                      Disarankan memilih tanggal minimal {MIN_RECOMMENDED_DAYS} hari dari hari ini agar proses review optimal.
                    </p>
                  )}
                </div>
                <div className="md:col-span-2">
                  <Label htmlFor="reg-desc" className={labelClass}>Deskripsi &amp; konsep acara <span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span></Label>
                  <Textarea
                    id="reg-desc"
                    value={form.description}
                    onChange={e => setField('description', e.target.value)}
                    rows={4}
                    required
                    placeholder="Ceritakan gambaran singkat kegiatan, tujuan acara, dan rangkaian acaranya..."
                    className={`${inputClass} resize-none`}
                    aria-invalid={!!fieldErrors.description}
                    aria-describedby={fieldErrors.description ? 'description-error' : 'description-hint'}
                  />
                  {fieldErrors.description ? (
                    <p id="description-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                      {fieldErrors.description}
                    </p>
                  ) : (
                    <p id="description-hint" className={hintClass}>
                      Minimal 30 karakter. Jelaskan apa yang akan berlangsung agar tim kami mudah meninjau.
                    </p>
                  )}
                </div>
                {/* Proposal / Company Profile Upload (optional) */}
                <div className="md:col-span-2">
                  <Label htmlFor="reg-proposal" className={labelClass}>
                    Lampiran Proposal Event / profil organisasi{' '}
                    <span className="font-normal text-[var(--wf-ink-muted)]">(opsional)</span>
                  </Label>
                  {/* Pengecualian kategori (a): input berkas tersembunyi — tetap native,
                      `Input` akan menggambar kotak yang tidak diinginkan. Karena `sr-only`
                      tidak mengeluarkannya dari pohon akses, label + pesan galat wajib
                      terhubung lewat `htmlFor`/`aria-describedby`. */}
                  <input
                    id="reg-proposal"
                    type="file"
                    accept=".pdf,.doc,.docx"
                    className="sr-only"
                    tabIndex={-1}
                    onChange={handleProposalChange}
                    aria-invalid={Boolean(proposalError)}
                    aria-describedby={proposalError ? 'reg-proposal-error' : 'reg-proposal-hint'}
                  />
                  {proposalFile ? (
                    <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" />
                        <span className="truncate text-sm text-[var(--wf-ink)]">{proposalFile.name}</span>
                        <span className="shrink-0 text-xs text-[var(--wf-ink-muted)]">{(proposalFile.size / (1024 * 1024)).toFixed(1)} MB</span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={removeProposalFile}
                        className="shrink-0 rounded-full p-2 text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-rule)] hover:text-[var(--wf-ink-muted)] active:translate-y-0"
                        aria-label="Hapus file"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => document.getElementById('reg-proposal')?.click()}
                      className={`flex h-auto min-h-[50px] w-full items-center justify-start gap-2 whitespace-normal rounded-[var(--radius-control)] border border-dashed border-[var(--wf-rule-strong)] bg-[var(--wf-board-2)] px-4 py-3 text-sm text-[var(--wf-ink-muted)] transition hover:border-[var(--wf-accent)] hover:bg-[var(--wf-board-2)] hover:text-[var(--wf-ink)] active:translate-y-0 ${focusRing} focus-visible:ring-0`}
                    >
                      <Paperclip className="h-4 w-4" aria-hidden="true" />
                      Pilih file
                    </Button>
                  )}
                  {proposalError ? (
                    <p id="reg-proposal-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">{proposalError}</p>
                  ) : proposalFile ? (
                    <p id="reg-proposal-hint" className={hintClass}>Lampiran siap dikirim. Ganti atau hapus lewat tombol di samping.</p>
                  ) : (
                    <p id="reg-proposal-hint" className={hintClass}>Opsional, tapi sangat membantu mempercepat proses review tim kami. Pilih file PDF atau Word (maks. 20 MB).</p>
                  )}
                  {uploading && (
                    <p className="mt-1 text-xs font-medium text-[var(--wf-ink-muted)]" role="status">Mengunggah lampiran...</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-4 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-md text-xs leading-6 text-[var(--wf-ink-muted)]">Data hanya digunakan untuk proses review pengajuan dan koordinasi acara.</p>
          <Button
            type="submit"
            disabled={submitting}
            className={`inline-flex h-auto min-h-[50px] items-center justify-center gap-2 whitespace-normal rounded-full bg-[var(--wf-cta)] px-7 py-3.5 text-sm font-bold text-[var(--wf-accent-ink)] shadow-sm transition hover:bg-[var(--wf-accent-hover)]! disabled:opacity-60 motion-reduce:transition-none active:translate-y-0 ${focusRing} focus-visible:ring-0`}
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {submitting ? (uploading ? 'Mengunggah lampiran...' : 'Sedang mengirim pengajuan...') : 'Kirim pengajuan event'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

export function CommunityRegistrationForm() {
  return (
    <section id="register" tabIndex={-1} className="scroll-mt-28 bg-[var(--wf-page)] px-4 py-16 outline-none sm:px-6 sm:py-24 lg:py-28">
      <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[0.85fr_1.15fr] md:items-start lg:gap-20">
        <div className="max-w-md md:sticky md:top-28">
          <RevealSection as="div">
            <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-[1.12] tracking-tight text-[var(--wf-ink)]">
              Ajukan acaramu di Metmal Bekasi
            </h2>
          </RevealSection>
          <p className="mt-5 text-sm leading-7 ui-text-secondary">
            Isi formulir ini untuk mengajukan konsep dan preferensi tanggalmu. Tim kami akan meninjau pengajuan dan menghubungi PIC dalam 5 hari kerja sebelum jadwal resmi dikunci.
          </p>
          <p className="mt-3 text-sm text-[var(--wf-ink-muted)]">
            Mau tanya-tanya dulu?{' '}
            <a href="https://wa.me/6281318534823" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
              Tanya lewat WhatsApp
            </a>
          </p>
          <div className="mt-8">
            <h3 className="text-sm font-bold text-[var(--wf-ink)]">Cara mengajukan acara</h3>
            <ol className="mt-3 space-y-2.5 text-sm leading-6 ui-text-secondary">
              <li className="flex gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)] text-xs font-bold text-[var(--wf-tint-ink)]">1</span>
                Pilih tipe organisasimu di bagian atas formulir.
              </li>
              <li className="flex gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)] text-xs font-bold text-[var(--wf-tint-ink)]">2</span>
                Lengkapi data organisasi, kontak PIC, serta rencana area dan tanggal acara. Kamu bisa melampirkan profil organisasi atau Proposal Event bila ada (opsional, PDF/Word maks. 20 MB).
              </li>
              <li className="flex gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)] text-xs font-bold text-[var(--wf-tint-ink)]">3</span>
                Kirim pengajuan, lalu tunggu kabar konfirmasi jadwal dan fasilitas lewat WhatsApp.
              </li>
            </ol>
          </div>
          <div className="mt-8 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--wf-accent)]" />
              </div>
              <p className="text-sm leading-6 ui-text-secondary">Review cepat dan transparan sebelum jadwal resmi dikunci</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--wf-accent)]" />
              </div>
              <p className="text-sm leading-6 ui-text-secondary">Pilihan area dan perlengkapan tanpa biaya sewa sesuai hasil review</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--wf-accent)]" />
              </div>
              <p className="text-sm leading-6 ui-text-secondary">Terbuka untuk semua komunitas, sekolah, kampus, perusahaan, EO, NGO, dan instansi</p>
            </div>
          </div>
        </div>
        <RegistrationForm />
      </div>
    </section>
  );
}
