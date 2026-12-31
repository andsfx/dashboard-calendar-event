import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NativeSelect } from '../native-select';

describe('NativeSelect', () => {
  it('uses readable control surface and ink while keeping an enabled status select accessible', () => {
    render(<NativeSelect aria-label="Status" defaultValue="upcoming"><option value="upcoming">Mendatang</option><option value="past">Selesai</option></NativeSelect>);
    const select = screen.getByRole('combobox', { name: 'Status' });
    expect(select).toBeEnabled();
    expect(select.className).toContain('bg-[var(--wf-board)]');
    expect(select.className).toContain('text-[var(--wf-ink)]');
    expect(select.className).toContain('border-[var(--wf-rule-control)]');
    expect(select.className).not.toContain('bg-input/50');
    expect(select.className).not.toContain('rounded-3xl');
  });
});