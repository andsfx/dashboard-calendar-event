import { type OrganizationType } from '../../types';
import { Input } from '../shadcn/input';
import { Label } from '../shadcn/label';
import { NativeSelect } from '../shadcn/native-select';

interface Props {
  orgType: OrganizationType;
  typeSpecificData: Record<string, string | number>;
  onChange: (data: Record<string, string | number>) => void;
  inputClass: string;
  labelClass: string;
  /** Submit-time errors keyed by `typeSpecificData` key (e.g. `communitySubType`). */
  typeErrors?: Record<string, string>;
}

const COMMUNITY_TYPES = [
  'Musik', 'Dance', 'Seni & Kreatif', 'Gaming', 'Olahraga', 'Pendidikan',
  'Fotografi', 'Kuliner', 'Teknologi', 'Sosial', 'Lainnya',
];

const EDUCATION_LEVELS = ['SD', 'SMP', 'SMA/SMK', 'D3', 'S1/D4', 'S2', 'S3'];
const INSTITUTION_TYPES = ['Negeri', 'Swasta'];
const INDUSTRIES = ['Retail', 'F&B', 'Teknologi', 'Properti', 'Keuangan', 'Kesehatan', 'Pendidikan', 'Manufaktur', 'Media', 'Lainnya'];
const EVENT_PURPOSES = ['CSR', 'Team Building', 'Product Launch', 'Gathering', 'Seminar', 'Exhibition', 'Lainnya'];
const EO_SPECIALIZATIONS = ['Music & Concert', 'Sports', 'Exhibition', 'Wedding', 'Corporate', 'Festival', 'Lainnya'];
const CAMPUS_ORG_TYPES = ['BEM', 'UKM', 'Himpunan', 'Komunitas Kampus', 'Lainnya'];
const NGO_FOCUS_AREAS = ['Pendidikan', 'Kesehatan', 'Lingkungan', 'Kemanusiaan', 'Pemberdayaan', 'Seni & Budaya', 'Lainnya'];

/**
 * Required type-specific fields, per organization type.
 *
 * Single source of truth: the `*` markers, the `required` attribute, and the
 * submit-time validation in CommunityRegistrationForm all read from here, so a
 * field cannot be marked required in the UI while being skipped on submit.
 * Keys map to `typeSpecificData` entries; error keys are `typeSpecificData.<key>`.
 */
export const TYPE_SPECIFIC_REQUIRED: Record<OrganizationType, { key: string; label: string }[]> = {
  community: [{ key: 'communitySubType', label: 'Tipe komunitas' }],
  school: [{ key: 'educationLevel', label: 'Jenjang pendidikan' }],
  company: [{ key: 'industry', label: 'Industri' }],
  eo: [{ key: 'specialization', label: 'Spesialisasi' }],
  campus: [
    { key: 'universityName', label: 'Nama universitas/kampus' },
    { key: 'campusOrgType', label: 'Tipe organisasi' },
  ],
  government: [{ key: 'department', label: 'Departemen / dinas' }],
  ngo: [{ key: 'focusArea', label: 'Bidang fokus' }],
  other: [{ key: 'customOrgType', label: 'Tipe organisasi' }],
};

function FieldLabel({ id, label, required, labelClass }: {
  id: string; label: string; required?: boolean; labelClass: string;
}) {
  return (
    <Label htmlFor={id} className={labelClass}>
      {label} {required && <><span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span></>}
    </Label>
  );
}

function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="mt-1.5 text-sm text-[var(--wf-error)]" role="alert">{error}</p>
  );
}

function SelectField({ id, label, value, options, onChange, labelClass, required, error }: {
  id: string; label: string; value: string; options: string[];
  onChange: (v: string) => void; inputClass: string; labelClass: string; required?: boolean; error?: string;
}) {
  return (
    <div>
      <FieldLabel id={id} label={label} required={required} labelClass={labelClass} />
      {/* `NativeSelect` menerapkan `className` ke wrapper dan membawa tampilan
          kontrolnya sendiri (seperti seluruh select lain di repo ini). */}
      <NativeSelect
        id={id}
        value={value}
        onChange={e => onChange(e.target.value)}
        required={required}
        className="w-full [&_select]:!h-auto [&_select]:!min-h-[50px] [&_select]:!rounded-[var(--radius-control)] [&_select]:!border-[var(--wf-rule-control)] [&_select]:!bg-[var(--wf-board-2)] [&_select]:!px-4 [&_select]:!py-3 [&_select]:!text-base [&_select]:!text-[var(--wf-ink)]"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        <option value="">Pilih…</option>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </NativeSelect>
      <FieldError id={id} error={error} />
    </div>
  );
}

function TextField({ id, label, value, onChange, inputClass, labelClass, placeholder, required, type = 'text', error }: {
  id: string; label: string; value: string; placeholder?: string;
  onChange: (v: string) => void; inputClass: string; labelClass: string; required?: boolean; type?: string; error?: string;
}) {
  return (
    <div>
      <FieldLabel id={id} label={label} required={required} labelClass={labelClass} />
      <Input
        id={id}
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className={inputClass}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <FieldError id={id} error={error} />
    </div>
  );
}

function NumberField({ id, label, value, onChange, inputClass, labelClass, placeholder }: {
  id: string; label: string; value: number | string; placeholder?: string;
  onChange: (v: number) => void; inputClass: string; labelClass: string;
}) {
  return (
    <div>
      <Label htmlFor={id} className={labelClass}>{label}</Label>
      <Input id={id} type="number" min={0} value={value} onChange={e => onChange(Number(e.target.value) || 0)} placeholder={placeholder} className={inputClass} />
    </div>
  );
}

export function TypeSpecificFields({ orgType, typeSpecificData, onChange, inputClass, labelClass, typeErrors }: Props) {
  const d = typeSpecificData;
  const set = (key: string, value: string | number) => onChange({ ...d, [key]: value });
  // `required` markers are derived from TYPE_SPECIFIC_REQUIRED so the `*`, the
  // `required` attribute, and submit-time validation can never disagree.
  const isRequired = (key: string) => (TYPE_SPECIFIC_REQUIRED[orgType] ?? []).some(f => f.key === key);
  const err = (key: string) => typeErrors?.[key];

  switch (orgType) {
    case 'community':
      return (
        <>
          <SelectField id="ts-community-type" label="Tipe komunitas" value={String(d.communitySubType || '')} options={COMMUNITY_TYPES} onChange={v => set('communitySubType', v)} inputClass={inputClass} labelClass={labelClass} required={isRequired('communitySubType')} error={err('communitySubType')} />
          <NumberField id="ts-member-count" label="Jumlah anggota" value={d.memberCount || ''} onChange={v => set('memberCount', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Estimasi jumlah anggota" />
          <TextField id="ts-social" label="Link media sosial" value={String(d.socialLinks || '')} onChange={v => set('socialLinks', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Link Instagram, TikTok, dan lainnya" />
        </>
      );

    case 'school':
      return (
        <>
          <SelectField id="ts-edu-level" label="Jenjang pendidikan" value={String(d.educationLevel || '')} options={EDUCATION_LEVELS} onChange={v => set('educationLevel', v)} inputClass={inputClass} labelClass={labelClass} required={isRequired('educationLevel')} error={err('educationLevel')} />
          <SelectField id="ts-inst-type" label="Tipe institusi" value={String(d.institutionType || '')} options={INSTITUTION_TYPES} onChange={v => set('institutionType', v)} inputClass={inputClass} labelClass={labelClass} />
          <NumberField id="ts-student-count" label="Jumlah siswa/mahasiswa" value={d.studentCount || ''} onChange={v => set('studentCount', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Estimasi jumlah" />
          <TextField id="ts-advisor" label="Nama guru/dosen pembimbing" value={String(d.advisorName || '')} onChange={v => set('advisorName', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Nama pembimbing" />
        </>
      );

    case 'company':
      return (
        <>
          <SelectField id="ts-industry" label="Industri" value={String(d.industry || '')} options={INDUSTRIES} onChange={v => set('industry', v)} inputClass={inputClass} labelClass={labelClass} required={isRequired('industry')} error={err('industry')} />
          <NumberField id="ts-employee-count" label="Jumlah karyawan" value={d.employeeCount || ''} onChange={v => set('employeeCount', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Estimasi jumlah" />
          <SelectField id="ts-purpose" label="Tujuan event" value={String(d.eventPurpose || '')} options={EVENT_PURPOSES} onChange={v => set('eventPurpose', v)} inputClass={inputClass} labelClass={labelClass} />
        </>
      );

    case 'eo':
      return (
        <>
          <SelectField id="ts-specialization" label="Spesialisasi" value={String(d.specialization || '')} options={EO_SPECIALIZATIONS} onChange={v => set('specialization', v)} inputClass={inputClass} labelClass={labelClass} required={isRequired('specialization')} error={err('specialization')} />
          <TextField id="ts-portfolio" label="Portfolio / event sebelumnya" value={String(d.portfolio || '')} onChange={v => set('portfolio', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Sebutkan event yang pernah kamu tangani" />
          <NumberField id="ts-team-size" label="Jumlah tim" value={d.teamSize || ''} onChange={v => set('teamSize', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Jumlah anggota tim" />
        </>
      );

    case 'campus':
      return (
        <>
          <TextField id="ts-university" label="Nama universitas/kampus" value={String(d.universityName || '')} onChange={v => set('universityName', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Nama kampus" required={isRequired('universityName')} error={err('universityName')} />
          <TextField id="ts-faculty" label="Fakultas / jurusan" value={String(d.faculty || '')} onChange={v => set('faculty', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Fakultas atau jurusan" />
          <SelectField id="ts-campus-org-type" label="Tipe organisasi" value={String(d.campusOrgType || '')} options={CAMPUS_ORG_TYPES} onChange={v => set('campusOrgType', v)} inputClass={inputClass} labelClass={labelClass} required={isRequired('campusOrgType')} error={err('campusOrgType')} />
          <NumberField id="ts-member-count" label="Jumlah anggota" value={d.memberCount || ''} onChange={v => set('memberCount', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Estimasi jumlah" />
        </>
      );

    case 'government':
      return (
        <>
          <TextField id="ts-department" label="Departemen / dinas" value={String(d.department || '')} onChange={v => set('department', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Nama departemen" required={isRequired('department')} error={err('department')} />
          <TextField id="ts-program" label="Nama program" value={String(d.programName || '')} onChange={v => set('programName', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Program yang akan dijalankan" />
        </>
      );

    case 'ngo':
      return (
        <>
          <SelectField id="ts-focus" label="Bidang fokus" value={String(d.focusArea || '')} options={NGO_FOCUS_AREAS} onChange={v => set('focusArea', v)} inputClass={inputClass} labelClass={labelClass} required={isRequired('focusArea')} error={err('focusArea')} />
          <TextField id="ts-reg-number" label="Nomor registrasi (opsional)" value={String(d.registrationNumber || '')} onChange={v => set('registrationNumber', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Nomor akta/registrasi" />
          <TextField id="ts-program" label="Deskripsi program" value={String(d.programDescription || '')} onChange={v => set('programDescription', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Program yang akan dijalankan" />
        </>
      );

    case 'other':
      return (
        <>
          <TextField id="ts-org-type-custom" label="Tipe organisasi" value={String(d.customOrgType || '')} onChange={v => set('customOrgType', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Jelaskan tipe organisasi kamu" required={isRequired('customOrgType')} error={err('customOrgType')} />
          <TextField id="ts-additional" label="Informasi tambahan" value={String(d.additionalInfo || '')} onChange={v => set('additionalInfo', v)} inputClass={inputClass} labelClass={labelClass} placeholder="Info tambahan yang relevan" />
        </>
      );

    default:
      return null;
  }
}
