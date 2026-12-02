import { ChangeEvent, FormEvent, useState } from 'react';
import { CheckCircle2, Send, ArrowLeft, Paperclip, FileText, X } from 'lucide-react';
import { submitCommunityRegistration, uploadRegistrationAttachment, type RegistrationProposalUpload } from '../../utils/domainApi';
import { ApiError } from '../../lib/rest';
import { RevealSection } from './CommunityRevealPrimitives';
import { Button } from '../shadcn/button';
import { Input } from '../shadcn/input';
import { Label } from '../shadcn/label';
import { Textarea } from '../shadcn/textarea';
import { OrganizationTypeSelector } from './OrganizationTypeSelector';
import { TypeSpecificFields, TYPE_SPECIFIC_REQUIRED } from './TypeSpecificFields';
import { type OrganizationType } from '../../types';
import { ORG_TYPE_LABELS } from './organizationTypeLabels';
import { validateEmail, validatePhone, validateInstagram } from '../../utils/validation';

const focusRing = 'ui-focus-ring';

function todayIso() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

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
  typeSpecificData: {},
};

export function RegistrationForm() {
  const [form, setForm] = useState<FormData>({ ...INITIAL_FORM });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [proposalFile, setProposalFile] = useState<File | null>(null);

  const MAX_PROPOSAL_SIZE = 20 * 1024 * 1024; // 20 MB
  const PROPOSAL_ALLOWED_TYPES = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];

  const handleProposalChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) { setProposalFile(null); setError(''); return; }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!PROPOSAL_ALLOWED_TYPES.includes(file.type) || !['pdf', 'doc', 'docx'].includes(ext)) {
      setProposalFile(null);
      setError('Format file belum didukung. Gunakan PDF atau Word.');
      return;
    }
    if (file.size > MAX_PROPOSAL_SIZE) {
      setProposalFile(null);
      setError('Ukuran file melebihi batas. Maksimal 20MB.');
      return;
    }
    setProposalFile(file);
    setError('');
  };

  const removeProposalFile = () => {
    setProposalFile(null);
    setError('');
  };

  const setField = <K extends keyof FormData>(key: K, value: FormData[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setError('');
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
    setError('');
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
    setError('');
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

    // Validate fields using validation utilities
    const errors: Record<string, string> = {};

    if (!form.organizationType) {
      errors.organizationType = 'Pilih tipe organisasi terlebih dahulu.';
    }

    if (!form.organizationName.trim()) {
      errors.organizationName = `${form.organizationType === 'community' ? 'Nama komunitas' : 'Nama organisasi'} wajib diisi.`;
    } else if (form.organizationName.trim().length < 3) {
      errors.organizationName = `${form.organizationType === 'community' ? 'Nama komunitas' : 'Nama organisasi'} terlalu pendek (minimal 3 karakter).`;
    } else if (form.organizationName.trim().length > 200) {
      errors.organizationName = `${form.organizationType === 'community' ? 'Nama komunitas' : 'Nama organisasi'} terlalu panjang (maksimal 200 karakter).`;
    }

    if (!form.pic.trim()) {
      errors.pic = 'Nama PIC wajib diisi.';
    }

    if (!form.phone.trim()) {
      errors.phone = 'Nomor WhatsApp wajib diisi.';
    }

    // Validate email (optional field - only validate if provided)
    if (form.email.trim()) {
      const emailResult = validateEmail(form.email);
      if (!emailResult.valid && emailResult.error) {
        errors.email = emailResult.error;
      }
    }

    // Validate phone (required field)
    const phoneResult = validatePhone(form.phone);
    if (!phoneResult.valid && phoneResult.error) {
      errors.phone = phoneResult.error;
    }

    // Validate Instagram (optional field - only validate if provided)
    if (form.instagram.trim()) {
      const instagramResult = validateInstagram(form.instagram);
      if (!instagramResult.valid && instagramResult.error) {
        errors.instagram = instagramResult.error;
      }
    }

    // Validate type-specific required fields. The `*` markers, the `required`
    // attributes, and this check all read TYPE_SPECIFIC_REQUIRED, so a field
    // shown as required can no longer slip through to the API empty.
    const requiredTypeFields = form.organizationType ? TYPE_SPECIFIC_REQUIRED[form.organizationType] : [];
    for (const field of requiredTypeFields) {
      const value = form.typeSpecificData[field.key];
      if (value === undefined || String(value).trim() === '') {
        errors[`typeSpecificData.${field.key}`] = `${field.label} wajib diisi.`;
      }
    }

    // If there are validation errors, set them and return early
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError('Periksa kolom yang ditandai, lalu kirim ulang.');
      return;
    }

    // Clear field errors if validation passes
    setFieldErrors({});

    // For community type, communityType comes from typeSpecificData
    const communityType = form.organizationType === 'community'
      ? String(form.typeSpecificData.communitySubType || '')
      : form.organizationType;

    setSubmitting(true);
    try {
      let proposal: RegistrationProposalUpload | undefined;
      if (proposalFile) {
        try {
          proposal = await uploadRegistrationAttachment(proposalFile);
        } catch (uploadErr) {
          setError(uploadErr instanceof Error ? uploadErr.message : 'Gagal mengunggah file. Coba lagi.');
          setSubmitting(false);
          return;
        }
      }
      await submitCommunityRegistration({
        communityName: form.organizationName,
        communityType,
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
      });
      setSubmitted(true);
    } catch (err) {
      // Name the problem, not just "coba lagi nanti": a rate-limit or an
      // already-submitted conflict needs a different user action than a
      // dropped connection.
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === '409') {
        setError('Pendaftaran ini sepertinya sudah terkirim. Cek WhatsApp kamu, atau hubungi tim kami.');
      } else if (code === '429') {
        setError('Terlalu banyak percobaan. Tunggu sebentar, lalu tekan Kirim pendaftaran lagi.');
      } else if (code === '400' || code === '422') {
        setError('Ada data yang belum sesuai. Periksa kembali kolom yang ditandai, lalu kirim ulang.');
      } else {
        setError('Koneksi terputus saat mengirim. Periksa jaringan kamu, lalu tekan Kirim pendaftaran lagi. Datamu masih ada di form ini.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    const orgType = form.organizationType as OrganizationType;
    const typeLabel = orgType ? (ORG_TYPE_LABELS[orgType] ?? 'Organisasi') : 'Organisasi';
    return (
      <div className="ui-dashboard-panel p-6 text-center sm:p-8">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-[var(--wf-tint)]">
          <CheckCircle2 className="h-8 w-8 text-[var(--wf-accent)]" />
        </div>
        <h3 className="mt-5 text-2xl font-bold text-[var(--wf-ink)]">Pendaftaran terkirim!</h3>
        <p className="mt-3 text-sm leading-7 ui-text-secondary">
          Terima kasih sudah mendaftar! Tim kami akan mereview dan menghubungi kamu segera.
          <br />Sambil menunggu, ikuti <a href="https://instagram.com/metmalbekasi" target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--wf-tint-ink)] hover:underline">@metmalbekasi</a> untuk update terbaru!
        </p>
        <Button
          type="button"
          variant="ghost"
          onClick={() => { setSubmitted(false); setForm({ ...INITIAL_FORM }); }}
          className={`mt-6 inline-flex h-auto items-center gap-2 whitespace-normal rounded-full border border-[var(--border-subtle)] px-5 py-2.5 text-sm font-semibold text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)] hover:text-[var(--wf-ink-muted)] active:translate-y-0 ${focusRing} focus-visible:ring-0`}
        >
          Daftar {typeLabel} lain
        </Button>
      </div>
    );
  }

  // `Input`/`Textarea` shadcn membawa tinggi bawaan (h-8); `h-auto` + padding asli
  // mempertahankan tinggi field lama.
  const inputClass = 'h-auto min-h-[50px] w-full rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-3 text-base text-[var(--wf-ink)] outline-none transition placeholder:text-[var(--wf-ink-muted)]! ui-focus-ring focus-visible:ring-0';
  const labelClass = 'mb-2 block text-sm font-semibold text-[var(--wf-ink)]';

  const showForm = !!form.organizationType;

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-describedby="registration-required-note"
      className="rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-5 shadow-[var(--wf-shadow)] sm:p-6 lg:p-9"
    >
      <p id="registration-required-note" className="mb-7 text-sm leading-6 text-[var(--wf-ink-muted)]">
        <span className="font-semibold text-[var(--wf-error)]" aria-hidden="true">*</span> Wajib diisi. Data hanya digunakan untuk proses pendaftaran dan koordinasi acara.
      </p>
      <fieldset className="min-w-0 border-0 p-0">
        <legend className="font-display text-xl font-bold text-[var(--wf-ink)]">1. Tentang organisasi</legend>
        <div className="mt-5">
          <OrganizationTypeSelector
            value={form.organizationType}
            onChange={handleOrgTypeChange}
            error={fieldErrors.organizationType}
          />
        </div>
      </fieldset>
 
       {showForm && (
        <fieldset className="mt-8 min-w-0 border-0 border-t border-[var(--wf-rule)] p-0 pt-7">
          <legend className="font-display text-xl font-bold text-[var(--wf-ink)]">2. Detail pendaftaran</legend>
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

          <div className="grid gap-5 md:grid-cols-2">
            {/* Organization Name */}
            <div className="md:col-span-2">
              <Label htmlFor="reg-org-name" className={labelClass}>
                {form.organizationType === 'community' ? 'Nama komunitas' : 'Nama organisasi'} <span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
              </Label>
              <Input
                id="reg-org-name"
                value={form.organizationName}
                onChange={e => setField('organizationName', e.target.value)}
                placeholder={form.organizationType === 'community' ? 'Nama komunitas' : 'Nama organisasi / lembaga'}
                required
                className={inputClass}
                aria-invalid={!!fieldErrors.organizationName}
                aria-describedby={fieldErrors.organizationName ? 'organization-name-error' : undefined}
              />
              {fieldErrors.organizationName && (
                <p id="organization-name-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                  {fieldErrors.organizationName}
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
              <Label htmlFor="reg-pic" className={labelClass}>Nama PIC <span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span></Label>
              <Input id="reg-pic" value={form.pic} onChange={e => setField('pic', e.target.value)} placeholder="Nama penanggung jawab" required className={inputClass} aria-invalid={!!fieldErrors.pic} aria-describedby={fieldErrors.pic ? 'pic-error' : undefined} />
              {fieldErrors.pic && (
                <p id="pic-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                  {fieldErrors.pic}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="reg-phone" className={labelClass}>Nomor WhatsApp <span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span></Label>
              <Input 
                id="reg-phone" 
                value={form.phone} 
                onChange={e => setField('phone', e.target.value)} 
                placeholder="Nomor WhatsApp" 
                type="tel" 
                autoComplete="tel" 
                required 
                className={inputClass}
                aria-invalid={!!fieldErrors.phone}
                aria-describedby={fieldErrors.phone ? 'phone-error' : 'phone-hint'}
              />
              <p id="phone-hint" className="mt-1.5 text-xs leading-5 text-[var(--wf-ink-muted)]">Contoh: 081234567890 atau +6281234567890.</p>
              {fieldErrors.phone && (
                <p id="phone-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                  {fieldErrors.phone}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="reg-email" className={labelClass}>Email <span className="font-normal text-[var(--wf-ink-muted)]">(opsional)</span></Label>
              <Input 
                id="reg-email" 
                value={form.email} 
                onChange={e => setField('email', e.target.value)} 
                placeholder="Email (opsional)" 
                type="email" 
                autoComplete="email" 
                className={inputClass}
                aria-invalid={!!fieldErrors.email}
                aria-describedby={fieldErrors.email ? 'email-error' : 'email-hint'}
              />
              <p id="email-hint" className="mt-1.5 text-xs leading-5 text-[var(--wf-ink-muted)]">Dipakai bila tim perlu mengirim detail pendaftaran.</p>
              {fieldErrors.email && (
                <p id="email-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                  {fieldErrors.email}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="reg-instagram" className={labelClass}>Instagram / media sosial</Label>
              <Input 
                id="reg-instagram" 
                value={form.instagram} 
                onChange={e => setField('instagram', e.target.value)} 
                placeholder="@username atau URL" 
                className={inputClass}
                aria-invalid={!!fieldErrors.instagram}
                aria-describedby={fieldErrors.instagram ? 'instagram-error' : undefined}
              />
              {fieldErrors.instagram && (
                <p id="instagram-error" className="mt-1 text-sm text-[var(--wf-error)]" role="alert">
                  {fieldErrors.instagram}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="reg-date" className={labelClass}>Preferensi tanggal event</Label>
              <Input id="reg-date" type="date" min={todayIso()} value={form.preferredDate} onChange={e => setField('preferredDate', e.target.value)} className={inputClass} />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="reg-desc" className={labelClass}>Deskripsi / proposal event</Label>
              <Textarea id="reg-desc" value={form.description} onChange={e => setField('description', e.target.value)} rows={4} placeholder="Ceritain tentang rencana event yang mau diadain di Metropolitan Mall Bekasi…" className={`${inputClass} resize-none`} aria-describedby="description-hint" />
              <p id="description-hint" className="mt-1.5 text-xs leading-5 text-[var(--wf-ink-muted)]">Ceritakan kegiatan, audiens, dan kebutuhan utama bila sudah ada.</p>
            </div>
            {/* Proposal / Company Profile Upload (optional) */}
            <div className="md:col-span-2">
              <Label className={labelClass}>Lampiran proposal / company profile (opsional)</Label>
              {/* Pengecualian kategori (b): input berkas tersembunyi — tetap native,
                  `Input` akan menggambar kotak yang tidak diinginkan. */}
              <input
                id="reg-proposal"
                type="file"
                accept=".pdf,.doc,.docx"
                className="sr-only"
                onChange={handleProposalChange}
              />
              {proposalFile ? (
                <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-[var(--wf-accent)]" />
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
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => document.getElementById('reg-proposal')?.click()}
                  className={`flex h-auto min-h-[50px] w-full items-center justify-start gap-2 whitespace-normal rounded-[var(--radius-control)] border border-dashed border-[var(--wf-rule-strong)] bg-[var(--wf-board-2)] px-4 py-3 text-sm text-[var(--wf-ink-muted)] transition hover:border-[var(--wf-accent)] hover:bg-[var(--wf-board-2)] hover:text-[var(--wf-ink)] active:translate-y-0 ${focusRing} focus-visible:ring-0`}
                >
                  <Paperclip className="h-4 w-4" />
                  Pilih file
                </Button>
              )}
              <p className="mt-1 text-xs text-[var(--wf-ink-muted)]">PDF atau Word (doc/docx), maks. 20 MB</p>
            </div>
          </div>
        </div>
        </fieldset>
      )}

      {error && <p className="mt-4 text-sm text-[var(--wf-error)]" role="alert">{error}</p>}

      <div className="mt-6 flex flex-col gap-4 border-t border-[var(--border-subtle)]  pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-md text-xs leading-6 text-[var(--wf-ink-muted)]">Data hanya digunakan untuk proses pendaftaran dan koordinasi acara.</p>
        <Button
          type="submit"
          disabled={submitting}
          className={`inline-flex h-auto min-h-[50px] items-center justify-center gap-2 whitespace-normal rounded-full bg-[var(--wf-cta)] px-7 py-3.5 text-sm font-bold text-[var(--wf-accent-ink)] shadow-sm transition hover:bg-[var(--wf-accent-hover)]! disabled:opacity-60 motion-reduce:transition-none active:translate-y-0 ${focusRing} focus-visible:ring-0`}
        >
          <Send className="h-4 w-4" />
          {submitting ? 'Mengirim…' : 'Kirim pendaftaran'}
        </Button>
      </div>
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
              Daftar event di Metmal Bekasi
            </h2>
          </RevealSection>
          <p className="mt-5 text-sm leading-7 ui-text-secondary">
            Isi formulir di bawah untuk mengajukan acara kamu. Tim kami meninjau pengajuan dan menghubungi PIC dalam 5 hari kerja.
          </p>
          <p className="mt-3 text-sm text-[var(--wf-ink-muted)]">
            Mau bertanya dulu?{' '}
            <a href="https://wa.me/6281318534823" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
              Tanya lewat WhatsApp
            </a>
          </p>
          <div className="mt-8">
            <h3 className="text-sm font-bold text-[var(--wf-ink)]">Cara mengisi formulir pendaftaran</h3>
            <ol className="mt-3 space-y-2.5 text-sm leading-6 ui-text-secondary">
              <li className="flex gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)] text-xs font-bold text-[var(--wf-tint-ink)]">1</span>
                Pilih tipe organisasi di bagian atas formulir.
              </li>
              <li className="flex gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)] text-xs font-bold text-[var(--wf-tint-ink)]">2</span>
                Lengkapi data organisasi dan PIC. Lampirkan profil organisasi atau Proposal Event bila ada (opsional, PDF/Word maks. 20 MB).
              </li>
              <li className="flex gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)] text-xs font-bold text-[var(--wf-tint-ink)]">3</span>
                Kirim pendaftaran. Tim kami menghubungi PIC lewat WhatsApp dalam 5 hari kerja.
              </li>
            </ol>
          </div>
          <div className="mt-8 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--wf-accent)]" />
              </div>
              <p className="text-sm leading-6 ui-text-secondary">Pengajuan ditinjau tim Metmal Bekasi dalam 5 hari kerja</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--wf-accent)]" />
              </div>
              <p className="text-sm leading-6 ui-text-secondary">Venue dan peralatan tanpa biaya sewa sesuai review dan Jadwal Event</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--wf-tint)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--wf-accent)]" />
              </div>
              <p className="text-sm leading-6 ui-text-secondary">Terbuka untuk komunitas, sekolah, kampus, perusahaan, EO, NGO, dan instansi</p>
            </div>
          </div>
        </div>
        <RegistrationForm />
      </div>
    </section>
  );
}
