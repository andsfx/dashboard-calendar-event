import { type KeyboardEvent } from 'react';
import { ORG_TYPE_LABELS } from './organizationTypeLabels';
import { type OrganizationType } from '../../types';
import { Button } from '../shadcn/button';
import { Users, GraduationCap, Building2, PartyPopper, School, Landmark, Heart, MoreHorizontal, Check } from 'lucide-react';

interface OrgTypeOption {
  value: OrganizationType;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'tosca' | 'pink' | 'muted';
}

const TONE_CLASS: Record<OrgTypeOption['tone'], string> = {
  tosca: 'bg-[var(--wf-tint)] text-[var(--wf-tint-ink)]',
  pink: 'bg-[var(--wf-pink)] text-[var(--wf-pink-ink)]',
  muted: 'bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)]',
};

const ORG_TYPES: OrgTypeOption[] = [
  { value: 'community', description: 'Musik, tari, seni, olahraga, gim, hobi, dan lainnya', icon: Users, tone: 'tosca' },
  { value: 'school', description: 'Pihak resmi SD, SMP, SMA, dan kampus', icon: GraduationCap, tone: 'tosca' },
  { value: 'company', description: 'Korporat, UMKM, dan startup', icon: Building2, tone: 'pink' },
  { value: 'eo', description: 'EO profesional maupun independen', icon: PartyPopper, tone: 'pink' },
  { value: 'campus', description: 'OSIS, BEM, UKM, dan himpunan', icon: School, tone: 'tosca' },
  { value: 'government', description: 'Dinas, kementerian, dan BUMN', icon: Landmark, tone: 'pink' },
  { value: 'ngo', description: 'Nirlaba, sosial, dan kemanusiaan', icon: Heart, tone: 'tosca' },
  { value: 'other', description: 'Di luar kategori di atas', icon: MoreHorizontal, tone: 'muted' },
];

interface Props {
  value: OrganizationType | '';
  onChange: (type: OrganizationType) => void;
  error?: string;
}

export function OrganizationTypeSelector({ value, onChange, error }: Props) {
  const selectedIndex = ORG_TYPES.findIndex(opt => opt.value === value);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;

    event.preventDefault();
    const lastIndex = ORG_TYPES.length - 1;
    let nextIndex = index;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = index === lastIndex ? 0 : index + 1;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = index === 0 ? lastIndex : index - 1;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = lastIndex;

    const nextOption = ORG_TYPES[nextIndex];
    if (!nextOption) return;

    onChange(nextOption.value);
    requestAnimationFrame(() => {
      document.getElementById(`organization-type-${nextOption.value}`)?.focus();
    });
  };

  // Breakpoint @min-[40rem] di bawah membutuhkan ancestor @container dari pemanggil.
  return (
    <div className="space-y-3">
      <p id="organization-type-label" className="text-sm font-semibold text-[var(--wf-ink)]">
        Tipe organisasi <span className="text-[var(--wf-error)]" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
      </p>
      <div
        className="grid grid-cols-2 gap-2.5 @min-[40rem]:grid-cols-4"
        role="radiogroup"
        aria-labelledby="organization-type-label"
        aria-describedby={error ? 'organization-type-error' : undefined}
        aria-required="true"
      >
        {ORG_TYPES.map((opt, index) => {
          const Icon = opt.icon;
          const isSelected = value === opt.value;
          return (
            <Button
              id={`organization-type-${opt.value}`}
              key={opt.value}
              type="button"
              variant="ghost"
              role="radio"
              aria-checked={isSelected}
              tabIndex={isSelected || (!value && index === Math.max(selectedIndex, 0)) ? 0 : -1}
              onClick={() => onChange(opt.value)}
              onKeyDown={event => handleKeyDown(event, index)}
              className={`ui-focus-ring relative flex min-h-[116px] min-w-0 h-auto flex-col items-center gap-2 whitespace-normal rounded-[var(--radius-control)] border-2 p-3 text-center font-normal transition-colors duration-200 motion-reduce:transition-none focus-visible:ring-0 active:translate-y-0 @min-[40rem]:p-4 ${
                isSelected
                  ? 'border-[var(--wf-accent)] bg-[var(--wf-tint)] shadow-sm hover:bg-[var(--wf-tint)]'
                  : error
                    ? 'border-[var(--wf-error)] bg-[var(--wf-board)] hover:border-[var(--wf-error)] hover:bg-[var(--wf-board)]'
                    : 'border-[var(--wf-rule-control)] bg-[var(--wf-board)] hover:bg-[var(--wf-board-2)] hover:shadow-sm'
              }`}
            >
              <div className={`flex size-10 items-center justify-center rounded-[var(--radius-control)] ${TONE_CLASS[opt.tone]}`}>
                <Icon className="h-5 w-5 size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 w-full break-words">
                <p className={`text-sm font-bold ${
                  isSelected
                    ? 'text-[var(--wf-tint-ink)]'
                    : 'text-[var(--wf-ink-muted)]'
                }`}>
                  {ORG_TYPE_LABELS[opt.value]}
                </p>
                <p className="mt-1 text-xs leading-snug text-[var(--wf-ink-muted)]">
                  {opt.description}
                </p>
              </div>
              {isSelected && (
                <div className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--wf-accent)] text-[var(--wf-accent-ink)]">
                  <Check className="h-3 w-3 size-3" strokeWidth={3} aria-hidden="true" />
                </div>
              )}
            </Button>
          );
        })}
      </div>
      {value === '' && (
        <p className="text-xs text-[var(--wf-ink-muted)]">
          Pilih salah satu tipe organisasimu di atas untuk membuka formulir (pengisian cuma sekitar 3 menit).
        </p>
      )}
      {error && (
        <p id="organization-type-error" className="text-sm text-[var(--wf-error)]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export { ORG_TYPES };
