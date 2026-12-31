import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NativeSelect } from '../native-select';
import { Input } from '../input';
import { Textarea } from '../textarea';
import { Checkbox } from '../checkbox';
import { RadioGroup, RadioGroupItem } from '../radio-group';
import { Switch } from '../switch';

const CONTROL_SURFACE = ['bg-[var(--wf-board)]', 'border-[var(--wf-rule-control)]'];

describe('Kontrol form memakai permukaan hangat, bukan bg-input/50 abu', () => {
  it('NativeSelect tetap enabled dan memakai latar kartu', () => {
    render(<NativeSelect aria-label="Status" defaultValue="upcoming"><option value="upcoming">Mendatang</option></NativeSelect>);
    const el = screen.getByRole('combobox', { name: 'Status' });
    expect(el).toBeEnabled();
    for (const c of CONTROL_SURFACE) expect(el.className).toContain(c);
    expect(el.className).not.toContain('bg-input/50');
    expect(el.className).not.toContain('rounded-3xl');
  });

  it('Input pencarian memakai latar kartu dan teks utama', () => {
    render(<Input aria-label="Cari event" type="search" />);
    const el = screen.getByRole('searchbox', { name: 'Cari event' });
    for (const c of CONTROL_SURFACE) expect(el.className).toContain(c);
    expect(el.className).toContain('text-[var(--wf-ink)]');
    expect(el.className).not.toContain('bg-input/50');
  });

  it('Textarea memakai latar kartu dan teks utama', () => {
    render(<Textarea aria-label="Catatan" />);
    const el = screen.getByRole('textbox', { name: 'Catatan' });
    for (const c of CONTROL_SURFACE) expect(el.className).toContain(c);
    expect(el.className).toContain('text-[var(--wf-ink)]');
    expect(el.className).not.toContain('bg-input/50');
  });

  it('Checkbox, RadioGroupItem, dan Switch tak memakai bg-input', () => {
    render(<><Checkbox aria-label="Pilih" /><RadioGroup aria-label="Pilihan"><RadioGroupItem value="a" aria-label="A" /></RadioGroup><Switch aria-label="Aktif" /></>);
    const boxes = [screen.getByRole('checkbox', { name: 'Pilih' }), screen.getByRole('radio', { name: 'A' }), screen.getByRole('switch', { name: 'Aktif' })];
    for (const el of boxes) {
      expect(el.className).not.toMatch(/bg-input/);
      expect(el.className).toContain('bg-[var(--wf-board)]');
    }
  });
});