import { describe, expect, it } from 'vitest';
import { cn } from '../cn';

describe('cn — Tailwind prefix conflict resolution (P2-8b)', () => {
  it('merges conditional values and ignores falsy entries', () => {
    expect(cn('px-2', false && 'px-4', null, undefined, 'py-1')).toBe('px-2 py-1');
  });

  it('keeps font-size and text-color independent for standard and arbitrary values', () => {
    expect(cn('text-sm', 'text-white')).toBe('text-sm text-white');
    expect(cn('text-[13px]', 'text-[var(--wf-ink)]')).toBe('text-[13px] text-[var(--wf-ink)]');
    expect(cn('text-[0.75rem]', 'text-[#16211b]')).toBe('text-[0.75rem] text-[#16211b]');
    expect(cn('text-[clamp(1rem,2vw,1.5rem)]', 'text-[rgb(22,33,27)]')).toBe(
      'text-[clamp(1rem,2vw,1.5rem)] text-[rgb(22,33,27)]',
    );
    expect(cn('text-[length:var(--title-size)]', 'text-[color:var(--wf-ink)]')).toBe(
      'text-[length:var(--title-size)] text-[color:var(--wf-ink)]',
    );
  });

  it('overwrites conflicting font-sizes and conflicting text-colors respectively', () => {
    expect(cn('text-sm', 'text-[13px]')).toBe('text-[13px]');
    expect(cn('text-[13px]', 'text-lg')).toBe('text-lg');
    expect(cn('text-[0.75rem]', 'text-[length:14px]')).toBe('text-[length:14px]');
    expect(cn('text-white', 'text-[var(--wf-ink)]')).toBe('text-[var(--wf-ink)]');
    expect(cn('text-[var(--wf-ink-muted)]', 'text-[#00918e]')).toBe('text-[#00918e]');
    expect(cn('text-[#00918e]', 'text-[color:var(--wf-accent)]')).toBe('text-[color:var(--wf-accent)]');
  });

  it('keeps text-alignment utilities separate from text-size and text-color', () => {
    expect(cn('text-left', 'text-[13px]', 'text-[var(--wf-ink)]')).toBe(
      'text-left text-[13px] text-[var(--wf-ink)]',
    );
    expect(cn('text-left', 'text-center')).toBe('text-center');
  });

  it('keeps border-width, border-style, and border-color independent (including bare border + arbitrary color)', () => {
    expect(cn('border', 'border-[var(--wf-rule)]')).toBe('border border-[var(--wf-rule)]');
    expect(cn('border-2', 'border-dashed', 'border-[#00918e]')).toBe(
      'border-2 border-dashed border-[#00918e]',
    );
    expect(cn('border-[1.5px]', 'border-[rgb(22,33,27)]')).toBe(
      'border-[1.5px] border-[rgb(22,33,27)]',
    );
    expect(cn('border-[length:var(--bw)]', 'border-[color:var(--wf-rule)]')).toBe(
      'border-[length:var(--bw)] border-[color:var(--wf-rule)]',
    );
  });

  it('overwrites conflicting border-widths (including bare border vs border-0 / border-2 / border-[1.5px])', () => {
    expect(cn('border', 'border-0')).toBe('border-0');
    expect(cn('border-2', 'border')).toBe('border');
    expect(cn('border', 'border-[1.5px]')).toBe('border-[1.5px]');
    expect(cn('border-[1.5px]', 'border-4')).toBe('border-4');
  });

  it('overwrites conflicting border-colors', () => {
    expect(cn('border-red-500', 'border-[var(--wf-rule)]')).toBe('border-[var(--wf-rule)]');
    expect(cn('border-[var(--wf-rule)]', 'border-[#00918e]')).toBe('border-[#00918e]');
    expect(cn('border-[#00918e]', 'border-[color:var(--wf-accent)]')).toBe('border-[color:var(--wf-accent)]');
  });

  it('preserves variant scopes (dark:, hover:, sm:) independently', () => {
    expect(
      cn(
        'border border-[var(--wf-rule)] hover:border-[var(--wf-accent)]',
        'dark:text-[13px] dark:text-[var(--wf-ink)]',
      ),
    ).toBe(
      'border border-[var(--wf-rule)] hover:border-[var(--wf-accent)] dark:text-[13px] dark:text-[var(--wf-ink)]',
    );
    expect(cn('hover:border', 'hover:border-2')).toBe('hover:border-2');
  });
});
