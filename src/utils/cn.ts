/** Helper classnames — gabung kondisional + rapikan konflik Tailwind.
 * Pengganti pola manual `.filter(Boolean).join(' ')` (tanpa tailwind-merge,
 * tanpa dependensi baru: resolusi konflik sederhana prefix-based).
 */
type ClassValue = string | false | null | undefined;

/** Grup konflik Tailwind per properti; ukuran teks/border dipisah dari warnanya. */
function conflictKey(cls: string): string | null {
  const scoped = cls.startsWith('dark:') ? cls.slice(5) : cls;
  const seg = scoped.split(':').pop() ?? scoped;
  const scope = cls.includes(':') ? cls.slice(0, cls.lastIndexOf(':') + 1) : '';
  const m = /^(p|m|px|py|pt|pb|pl|pr|mx|my|mt|mb|ml|mr|gap|text|bg|border|rounded|shadow|w|h|max-w|min-w|grid-cols)-(.+)$/.exec(seg);
  if (!m) return null;
  const prop = m[1] ?? '';
  const rest = m[2] ?? '';
  if (prop === 'text') {
    // text-sm (ukuran) dan text-white (warna) adalah properti berbeda.
    return `${scope}${/^(xs|sm|base|lg|xl|[2-9]xl)$/.test(rest) ? 'text-size' : 'text-color'}`;
  }
  if (prop === 'border') {
    // border-2 (lebar), border-dashed (gaya), dan border-red-500 (warna)
    // tidak saling menimpa.
    if (/^(0|2|4|8|\[.+\])$/.test(rest)) return `${scope}border-width`;
    if (/^(solid|dashed|dotted|double|none|hidden)$/.test(rest)) return `${scope}border-style`;
    return `${scope}border-color`;
  }
  return `${scope}${prop}`;
}

/** cn('a', cond && 'b', undefined) → 'a b'. Kelas konflik terakhir menang. */
export function cn(...values: ClassValue[]): string {
  const out: string[] = [];
  const pos: Record<string, number> = {};
  for (const v of values) {
    if (!v) continue;
    for (const cls of v.split(/\s+/)) {
      if (!cls) continue;
      const key = conflictKey(cls);
      if (key === null) {
        out.push(cls);
        continue;
      }
      const prev = pos[key];
      if (prev === undefined) {
        pos[key] = out.length;
        out.push(cls);
      } else {
        out[prev] = cls;
      }
    }
  }
  return out.join(' ');
}
