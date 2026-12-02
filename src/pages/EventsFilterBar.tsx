import { Search, X } from 'lucide-react';
import { Button } from '../components/shadcn/button';
import { Input } from '../components/shadcn/input';
import { ToggleGroup, ToggleGroupItem } from '../components/shadcn/toggle-group';

export interface EventsFilterBarProps {
  waktu: string | null;
  onWaktuChange: (value: string | null) => void;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onClearSearch: () => void;
}

export function EventsFilterBar({
  waktu, onWaktuChange, searchInput, onSearchInputChange, onClearSearch,
}: EventsFilterBarProps) {
  return (
        <section id="filter" aria-label="Filter jadwal event" className="sticky top-[calc(4rem+1px)] z-30 border-y border-black/5 bg-[var(--wf-page)]/95 px-4 py-2 backdrop-blur-sm sm:px-6 sm:py-4">
          <div className="mx-auto flex max-w-7xl flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            {/* Satu kontrol satu-of (`radiogroup` Radix): tab tidak membungkus
                (4 tab butuh ~361px di 390px), jadi strip tetap pendek dan
                anchor `scroll-margin-top` 13rem sah. Sentinel "Semua aktif"
                (bukan "Semua") karena halaman ini memang hanya memuat event
                yang belum selesai — label "Semua" akan menjanjikan arsip yang
                sengaja tidak dirender, sementara "Aktif" sendirian ambigu
                (dibaca "sedang berlangsung"). Tiap segmen `min-h-11` (44px). */}
            <ToggleGroup
              type="single"
              value={waktu ?? 'aktif'}
              onValueChange={onWaktuChange}
              aria-label="Filter waktu"
              className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)] p-1"
            >
              {([['aktif', 'Semua aktif'], ['hari-ini', 'Hari ini'], ['besok', 'Besok'], ['akhir-pekan', 'Akhir pekan ini']] as const).map(([value, label]) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  className="h-auto min-h-11 shrink-0 rounded-full px-4 py-2 font-mono text-xs font-bold uppercase tracking-[0.08em] text-[var(--wf-ink-muted)] transition-colors whitespace-nowrap hover:bg-[var(--wf-board-2)] hover:text-[var(--wf-ink)] aria-checked:bg-[var(--wf-accent)]! aria-checked:text-[var(--wf-accent-ink)]! aria-checked:hover:bg-[var(--wf-accent-hover)]! aria-checked:hover:text-[var(--wf-accent-ink)]! ui-focus-ring"
                >
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--wf-ink-muted)]"
                aria-hidden="true"
              />
              <Input
                type="text"
                value={searchInput}
                onChange={(e) => onSearchInputChange(e.target.value)}
                aria-label="Cari event"
                placeholder="Cari nama lomba, workshop, kajian..."
                className="ui-focus-ring h-11! w-full! rounded-lg border border-[var(--wf-rule-control)]! bg-[var(--wf-board)]! pl-9! pr-8! text-sm! text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus-visible:border-[var(--wf-accent)]! dark:bg-[var(--wf-board)]!"
              />
              {searchInput && (
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={onClearSearch}
                    aria-label="Hapus pencarian"
                    className="relative touch-target-hit rounded-full! text-[var(--wf-ink-muted)] hover:bg-[var(--wf-board-2)]! hover:text-[var(--wf-ink)]!"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </section>

  );
}
