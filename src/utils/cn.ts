/** Helper classnames — gabung kondisional + rapikan konflik Tailwind.
 * Pengganti pola manual `.filter(Boolean).join(' ')` (tanpa tailwind-merge,
 * tanpa dependensi baru: resolusi konflik sederhana prefix-based).
 */
type ClassValue = string | false | null | undefined;

const ARBITRARY_LENGTH_RE =
  /^\[(?:length:.+|(?:-?\d+(?:\.\d+)?|\.\d+)(?:px|rem|em|%|vw|vh|vmin|vmax|svw|svh|lvw|lvh|dvw|dvh|ch|ex|cap|ic|lh|rlh|pt|pc|in|cm|mm|q)|(?:clamp|min|max|calc)\(.+\))\]$/i;

const ARBITRARY_COLOR_RE =
  /^\[(?:color:.+|#[0-9a-f]{3,8}|(?:rgba?|hsla?|oklch|oklab|lab|lch|color|color-mix|light-dark|var)\(.+\))\]$/i;

function isArbitraryLength(rest: string): boolean {
  return ARBITRARY_LENGTH_RE.test(rest);
}

function isArbitraryColor(rest: string): boolean {
  return ARBITRARY_COLOR_RE.test(rest);
}

/** Pisahkan prefix varian Tailwind (`dark:`, `hover:`, `sm:`) tanpa membelah `:` di dalam `[length:...]`. */
function splitVariants(cls: string): { scope: string; seg: string } {
  let bracketDepth = 0;
  let lastColonOutsideBrackets = -1;
  for (let i = 0; i < cls.length; i++) {
    const ch = cls[i];
    if (ch === '[') bracketDepth++;
    else if (ch === ']' && bracketDepth > 0) bracketDepth--;
    else if (ch === ':' && bracketDepth === 0) lastColonOutsideBrackets = i;
  }
  if (lastColonOutsideBrackets === -1) {
    return { scope: '', seg: cls };
  }
  return {
    scope: cls.slice(0, lastColonOutsideBrackets + 1),
    seg: cls.slice(lastColonOutsideBrackets + 1),
  };
}

/** Grup konflik Tailwind per properti; ukuran teks/border dipisah dari warnanya. */
function conflictKey(cls: string): string | null {
  const { scope, seg } = splitVariants(cls);

  // Bare `border` (= border-width: 1px) satu bucket dengan `border-0`/`border-2`/`border-[1.5px]`,
  // tetapi TIDAK menimpa `border-[var(--wf-rule)]` atau `border-red-500` (border-color).
  if (seg === 'border') {
    return `${scope}border-width`;
  }

  const m = /^(p|m|px|py|pt|pb|pl|pr|mx|my|mt|mb|ml|mr|gap|text|bg|border|rounded|shadow|w|h|max-w|min-w|grid-cols)-(.+)$/.exec(seg);
  if (!m) return null;
  const prop = m[1] ?? '';
  const rest = m[2] ?? '';
  if (prop === 'text') {
    if (/^(left|center|right|justify|start|end)$/.test(rest)) return `${scope}text-align`;
    if (/^(wrap|nowrap|balance|pretty)$/.test(rest)) return `${scope}text-wrap`;
    if (/^(ellipsis|clip)$/.test(rest)) return `${scope}text-overflow`;
    if (/^(2xs|xs|sm|base|lg|xl|[2-9]xl)$/.test(rest) || isArbitraryLength(rest)) {
      return `${scope}text-size`;
    }
    return `${scope}text-color`;
  }
  if (prop === 'border') {
    // border / border-2 / border-[1.5px] (lebar), border-dashed (gaya),
    // dan border-red-500 / border-[var(--wf-rule)] (warna) tidak saling menimpa.
    if (/^(solid|dashed|dotted|double|none|hidden)$/.test(rest)) return `${scope}border-style`;
    if (/^(0|2|4|8)$/.test(rest) || isArbitraryLength(rest)) return `${scope}border-width`;
    if (isArbitraryColor(rest)) return `${scope}border-color`;
    if (/^(x|y|t|r|b|l|s|e)(?:-(?:0|2|4|8)|-\[.+\])?$/.test(rest)) {
      const side = rest.split('-')[0] ?? rest;
      const sideRest = rest.slice(side.length + 1);
      if (!sideRest || /^(0|2|4|8)$/.test(sideRest) || isArbitraryLength(sideRest)) {
        return `${scope}border-${side}-width`;
      }
      return `${scope}border-${side}-color`;
    }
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
