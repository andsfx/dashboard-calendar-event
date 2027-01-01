import '@testing-library/jest-dom';
import { StrictMode } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TenantSurveyEventPicker from '../TenantSurveyEventPicker';
import type { PublicTenantSurveyEventInfo } from '../../../utils/domainApi';

const { fetchEvents } = vi.hoisted(() => ({ fetchEvents: vi.fn() }));
vi.mock('../../../utils/domainApi', () => ({
  fetchPublicTenantSurveyEvents: fetchEvents,
}));

const EVENT: PublicTenantSurveyEventInfo = {
  id: 'event-1', acara: 'Festival komunitas', tanggal: '2026-12-31',
  lokasi: 'Atrium', eo: 'Komunitas Bekasi', status: 'past', is_active: true,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

function renderPicker() {
  return render(<MemoryRouter><TenantSurveyEventPicker /></MemoryRouter>);
}

beforeEach(() => { fetchEvents.mockReset(); });

describe('TenantSurveyEventPicker — percobaan ulang daftar event', () => {
  it('menghapus galat selama retry lalu menampilkan event setelah berhasil melalui keyboard', async () => {
    const pending = deferred<PublicTenantSurveyEventInfo[]>();
    fetchEvents.mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(pending.promise);
    const user = userEvent.setup();
    renderPicker();

    await screen.findByRole('heading', { name: 'Gagal memuat' });
    const retry = screen.getByRole('button', { name: 'Coba lagi' });
    expect(screen.getByRole('alert')).toHaveTextContent('Gagal memuat data event');
    await user.tab();
    expect(retry).toHaveFocus();
    await user.keyboard('{Enter}');

    expect(fetchEvents).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status')).toHaveTextContent('Memuat event survei tenant');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Coba lagi' })).not.toBeInTheDocument();

    await act(async () => { pending.resolve([EVENT]); });
    expect(screen.getByRole('button', { name: /Isi survey tenant untuk event Festival komunitas/ })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('memulihkan tombol retry bila percobaan berikutnya kembali gagal', async () => {
    const pending = deferred<PublicTenantSurveyEventInfo[]>();
    fetchEvents.mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(pending.promise);
    const user = userEvent.setup();
    renderPicker();
    await user.click(await screen.findByRole('button', { name: 'Coba lagi' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await act(async () => { pending.reject(new Error('still offline')); });
    expect(screen.getByRole('alert')).toHaveTextContent('Gagal memuat data event');
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeEnabled();
    expect(screen.queryByRole('heading', { name: 'Survei belum tersedia' })).not.toBeInTheDocument();
  });

  it('membedakan daftar kosong yang berhasil dimuat dari kegagalan jaringan', async () => {
    fetchEvents.mockResolvedValueOnce([]);
    renderPicker();
    await screen.findByRole('heading', { name: 'Survei belum tersedia' });
    expect(screen.getByRole('status')).toHaveTextContent(/Survei tenant belum dibuka admin/);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Coba lagi' })).not.toBeInTheDocument();
  });

  it('membersihkan galat lama saat retry sukses dengan daftar kosong', async () => {
    fetchEvents.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
    const user = userEvent.setup();
    renderPicker();
    await user.click(await screen.findByRole('button', { name: 'Coba lagi' }));
    await screen.findByRole('heading', { name: 'Survei belum tersedia' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('Gagal memuat data event')).not.toBeInTheDocument();
  });

  it('mengabaikan respons effect yang sudah dibatalkan setelah StrictMode memuat ulang', async () => {
    const stale = deferred<PublicTenantSurveyEventInfo[]>();
    const current = deferred<PublicTenantSurveyEventInfo[]>();
    fetchEvents.mockReturnValueOnce(stale.promise).mockReturnValueOnce(current.promise);
    render(<StrictMode><MemoryRouter><TenantSurveyEventPicker /></MemoryRouter></StrictMode>);
    await waitFor(() => { expect(fetchEvents).toHaveBeenCalledTimes(2); });
    await act(async () => { current.resolve([EVENT]); });
    await act(async () => { stale.reject(new Error('late failure')); });
    expect(screen.getByRole('button', { name: /Isi survey tenant untuk event Festival komunitas/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
