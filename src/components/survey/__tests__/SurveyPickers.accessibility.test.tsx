import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EventFilterSearch, EventShareRow } from '../TenantSurveyResultsParts';
import { TenantSearchSelect } from '../TenantSurveyShared';

const EVENTS = [
  { id: 'event-kopi', label: 'Festival Kopi', status: 'past', dateStr: '2026-12-20' },
  { id: 'event-buku', label: 'Pameran Buku', status: 'ongoing', dateStr: '2026-12-31' },
];

const TENANTS = [
  { id: 'tenant-kopi', name: 'Kopi Kita', floor: 'LT1', lot: '01', category: 'CAFE', logo: '', pic: '', picTelp: '', status: 'active', participantEvoucher: '' },
  { id: 'tenant-roti', name: 'Roti Kita', floor: 'LT2', lot: '02', category: 'FOOD', logo: '', pic: '', picTelp: '', status: 'active', participantEvoucher: '' },
];

function renderTenantPicker(onChange = vi.fn(), onTenantSelect = vi.fn()) {
  function Harness() {
    const [value, setValue] = useState('');
    return (
      <>
        <label htmlFor="tenant-picker">Nama tenant</label>
        <TenantSearchSelect
          id="tenant-picker"
          value={value}
          onChange={(next) => { setValue(next); onChange(next); }}
          onTenantSelect={onTenantSelect}
        />
        <button type="button">Sesudah pemilih</button>
      </>
    );
  }
  render(<Harness />);
  return { input: screen.getByRole('combobox', { name: 'Nama tenant' }), onChange, onTenantSelect };
}

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, data: TENANTS }), { status: 200 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
  else Reflect.deleteProperty(navigator, 'clipboard');
});

describe('EventFilterSearch — combobox keyboard', () => {
  it('memisahkan input dari listbox dan memilih hasil dengan panah/Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<EventFilterSearch value="all" options={EVENTS} onChange={onChange} />);
    const trigger = screen.getByRole('button', { name: 'Filter nama event' });
    await user.click(trigger);
    const input = await screen.findByRole('combobox', { name: 'Cari event' });
    await waitFor(() => expect(input).toHaveFocus());
    const listbox = screen.getByRole('listbox', { name: 'Nama event' });
    expect(listbox).not.toContainElement(input);
    expect(input).toHaveAttribute('aria-controls', listbox.id);
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(within(listbox).getAllByRole('option')).toHaveLength(3);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    const activeId = input.getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    expect(document.getElementById(activeId ?? '')).toHaveTextContent('Festival Kopi');
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('event-kopi');
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('ArrowUp memilih pilihan terakhir dan Escape mengembalikan fokus tanpa commit', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<EventFilterSearch value="all" options={EVENTS} onChange={onChange} />);
    const trigger = screen.getByRole('button', { name: 'Filter nama event' });
    await user.click(trigger);
    const input = await screen.findByRole('combobox', { name: 'Cari event' });
    await waitFor(() => expect(input).toHaveFocus());
    await user.keyboard('{ArrowUp}');
    expect(document.getElementById(input.getAttribute('aria-activedescendant') ?? '')).toHaveTextContent('Pameran Buku');
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Escape menutup popup setelah Shift+Tab kembali ke tombol pemicu', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<EventFilterSearch value="all" options={EVENTS} onChange={onChange} />);
    const trigger = screen.getByRole('button', { name: 'Filter nama event' });
    await user.click(trigger);
    const input = await screen.findByRole('combobox', { name: 'Cari event' });
    await waitFor(() => expect(input).toHaveFocus());
    await user.tab({ shift: true });
    expect(trigger).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('hasil kosong diumumkan di luar listbox dan filter membuang active descendant lama', async () => {
    const user = userEvent.setup();
    render(<EventFilterSearch value="all" options={EVENTS} onChange={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Filter nama event' }));
    const input = await screen.findByRole('combobox', { name: 'Cari event' });
    await waitFor(() => expect(input).toHaveFocus());
    await user.keyboard('{ArrowDown}{ArrowDown}');
    await user.type(input, 'Tidak cocok');
    expect(input).not.toHaveAttribute('aria-activedescendant');
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Tidak ada event cocok');
    expect(screen.getByRole('listbox')).not.toContainElement(status);
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('Tab meninggalkan opsi tanpa memasukkan semua pilihan ke urutan fokus', async () => {
    const user = userEvent.setup();
    render(<>
      <EventFilterSearch value="all" options={EVENTS} onChange={vi.fn()} />
      <button type="button">Sesudah pemilih</button>
    </>);
    await user.click(screen.getByRole('button', { name: 'Filter nama event' }));
    const input = await screen.findByRole('combobox', { name: 'Cari event' });
    await waitFor(() => expect(input).toHaveFocus());
    await user.tab();
    expect(screen.getByRole('button', { name: 'Sesudah pemilih' })).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});

describe('TenantSearchSelect — opsi dan status', () => {
  it('menempatkan status loading/kosong di luar listbox', async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockImplementation(async () => new Response(JSON.stringify({ success: true, data: [] }), { status: 200 }));
    const { input } = renderTenantPicker();
    await user.type(input, 'Kosong');
    const loading = screen.getByRole('status');
    expect(loading).toHaveTextContent('Memuat tenant');
    expect(screen.getByRole('listbox', { name: 'Daftar tenant' })).not.toContainElement(loading);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Tidak ada tenant cocok'));
    expect(screen.getByRole('listbox')).not.toContainElement(screen.getByRole('status'));
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('memilih tenant dengan keyboard, menjaga fokus input, dan menutup dengan Escape', async () => {
    const user = userEvent.setup();
    const { input, onChange, onTenantSelect } = renderTenantPicker();
    await user.type(input, 'Kita');
    const first = await screen.findByRole('option', { name: /Kopi Kita/ });
    expect(first).toHaveAttribute('tabindex', '-1');
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', first.id);
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('Kopi Kita');
    expect(onTenantSelect).toHaveBeenCalledWith(TENANTS[0]);
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).not.toHaveAttribute('aria-activedescendant');
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await user.keyboard('{ArrowDown}');
    expect(input).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('tidak mengizinkan Enter memilih hasil query lama saat query baru dimuat', async () => {
    const user = userEvent.setup();
    const { input, onTenantSelect } = renderTenantPicker();
    await user.type(input, 'Kita');
    await screen.findByRole('option', { name: /Kopi Kita/ });
    await user.keyboard('{ArrowDown}');
    vi.mocked(fetch).mockImplementation(() => new Promise<Response>(() => {}));
    await user.type(input, ' baru');
    expect(input).not.toHaveAttribute('aria-activedescendant');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onTenantSelect).not.toHaveBeenCalled();
  });

  it('memakai ID opsi berbeda untuk dua pemilih tenant', async () => {
    const user = userEvent.setup();
    render(<>
      <label htmlFor="tenant-one">Tenant satu</label>
      <TenantSearchSelect id="tenant-one" value="" onChange={vi.fn()} />
      <label htmlFor="tenant-two">Tenant dua</label>
      <TenantSearchSelect id="tenant-two" value="" onChange={vi.fn()} />
    </>);
    const first = screen.getByRole('combobox', { name: 'Tenant satu' });
    const second = screen.getByRole('combobox', { name: 'Tenant dua' });
    await user.type(first, 'Kita');
    await screen.findByRole('option', { name: /Kopi Kita/ });
    const firstId = screen.getByRole('option', { name: /Kopi Kita/ }).id;
    await user.type(second, 'Kita');
    await screen.findByRole('option', { name: /Kopi Kita/ });
    expect(screen.getByRole('option', { name: /Kopi Kita/ }).id).not.toBe(firstId);
  });

  it('menaruh galat/retry di luar listbox lalu memuat ulang', async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockRejectedValueOnce(new Error('Offline'));
    const { input } = renderTenantPicker();
    await user.type(input, 'Kita');
    const alert = await screen.findByRole('alert');
    expect(screen.getByRole('listbox')).not.toContainElement(alert);
    await user.click(within(alert).getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByRole('option', { name: /Kopi Kita/ })).toBeInTheDocument();
    expect(input).toHaveFocus();
  });
});

describe('EventShareRow — clipboard feedback', () => {
  const event = { id: 'event-kopi', acara: 'Festival Kopi', status: 'past' as const, dateStr: '2026-12-20', tanggal: '20 Desember 2026' };

  it('menunggu writeText sebelum mengumumkan sukses', async () => {
    let finishCopy: (() => void) | undefined;
    const writeText = vi.fn(() => new Promise<void>((resolve) => { finishCopy = resolve; }));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<EventShareRow event={event} />);
    fireEvent.click(screen.getByRole('button', { name: 'Salin tautan' }));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByRole('button', { name: 'Menyalin…' })).toBeDisabled();
    await act(async () => { finishCopy?.(); });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Tautan formulir berhasil disalin.'));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/tenant-survey/event-kopi`);
    expect(screen.getByRole('button', { name: 'Tersalin' })).toBeInTheDocument();
  });

  it.each(['ditolak', 'tidak tersedia'])('mengumumkan gagal jika clipboard %s', async (state) => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: state === 'ditolak' ? { writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')) } : undefined });
    render(<EventShareRow event={event} />);
    fireEvent.click(screen.getByRole('button', { name: 'Salin tautan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal menyalin tautan');
    expect(screen.getByRole('alert')).toHaveTextContent('/tenant-survey/event-kopi');
    expect(screen.getByRole('button', { name: 'Salin tautan' })).toBeEnabled();
  });
});
