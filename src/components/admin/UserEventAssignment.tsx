import { Checkbox } from '../shadcn/checkbox';
import { Label } from '../shadcn/label';

export interface AssignableEvent {
  id: string;
  acara: string;
}

interface Props {
  events: AssignableEvent[];
  selected: string[];
  onChange: (next: string[]) => void;
  idPrefix: string;
}

/**
 * Pemilih event untuk akun `eo_tenant` (`users.assigned_events`). Tanpa
 * penugasan, `canAccessSurveyEvent` menolak semua event sehingga akun baru
 * langsung 403 di modul survei tenant.
 */
export function UserEventAssignment({ events, selected, onChange, idPrefix }: Props) {
  const toggle = (id: string, checked: boolean) => {
    const next = checked ? [...selected, id] : selected.filter(x => x !== id);
    onChange(Array.from(new Set(next)));
  };

  return (
    <fieldset className="rounded-xl border border-[var(--wf-rule)] p-3 sm:col-span-2">
      <legend className="px-1 text-xs font-medium text-[var(--wf-ink-muted)]">
        Event yang ditugaskan
      </legend>
      {events.length === 0 ? (
        <p className="text-xs text-[var(--wf-ink-muted)]">Belum ada event untuk ditugaskan.</p>
      ) : (
        <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
          {events.map(ev => {
            const id = `${idPrefix}-${ev.id}`;
            return (
              <Label key={ev.id} htmlFor={id} className="flex cursor-pointer items-start gap-2 text-sm font-normal text-[var(--wf-ink)]">
                <Checkbox
                  id={id}
                  checked={selected.includes(ev.id)}
                  onCheckedChange={checked => toggle(ev.id, checked === true)}
                  className="mt-0.5 shrink-0"
                />
                <span className="min-w-0 break-words">{ev.acara}</span>
              </Label>
            );
          })}
        </div>
      )}
      <p className="mt-2 text-[11px] text-[var(--wf-ink-muted)]">
        Akun EO/Tenant hanya bisa mengakses survei untuk event yang dipilih di sini.
      </p>
    </fieldset>
  );
}
