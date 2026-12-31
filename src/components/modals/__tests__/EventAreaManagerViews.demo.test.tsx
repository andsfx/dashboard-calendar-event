import '@testing-library/jest-dom';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AreaMappingView } from '../EventAreaManagerViews';

const baseProps = {
  rows: [{ lokasi: 'Atrium Lama', eventCount: 2, draftCount: 0, currentAreaId: null }],
  areas: [{ id: 'era-1', name: 'Atrium', description: '', coverPhotoUrl: '', sortOrder: 0, isActive: true, photoCount: 0, capacity: 500, spaceType: 'indoor' as const }],
  choice: { 'Atrium Lama': 'era-1' },
  rename: { 'Atrium Lama': true },
  target: { 'Atrium Lama': 'Atrium' },
  isLoading: false,
  isApplying: false,
  result: '',
  readOnly: true,
  onChoiceChange: vi.fn(),
  onRenameChange: vi.fn(),
  onTargetChange: vi.fn(),
  onApply: vi.fn(),
};

describe('AreaMappingView — demo read-only (O-22)', () => {
  it('menonaktifkan select, checkbox, dan input teks saat readOnly', () => {
    render(<AreaMappingView {...baseProps} />);

    expect(screen.getByRole('combobox', { name: /Area untuk Atrium Lama/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Seragamkan teks lokasi' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: /Teks lokasi baru untuk Atrium Lama/ })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Terapkan Pemetaan/ })).not.toBeInTheDocument();
  });

  it('mengaktifkan kontrol saat admin (readOnly=false)', () => {
    render(<AreaMappingView {...baseProps} readOnly={false} />);

    expect(screen.getByRole('combobox', { name: /Area untuk Atrium Lama/ })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Seragamkan teks lokasi' })).toBeEnabled();
    expect(screen.getByRole('textbox', { name: /Teks lokasi baru untuk Atrium Lama/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Terapkan Pemetaan/ })).toBeInTheDocument();
  });
});
