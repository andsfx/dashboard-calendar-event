import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnnualThemeCrudModal } from '../AnnualThemeCrudModal';
import type { AnnualTheme } from '../../../types';
import { useThemeHandlers } from '../../../hooks/useThemeHandlers';
import { createAnnualTheme, updateAnnualTheme } from '../../../utils/api/eventsApi';

const theme: AnnualTheme = {
  id: 'theme-1', name: 'Tema Januari', dateStart: '2027-01-01', dateEnd: '2027-01-31', color: '#00918e',
};

afterEach(() => { vi.unstubAllGlobals(); });

function ThemeSaveHarness({ editingTheme }: { editingTheme: AnnualTheme | null }) {
  const handlers = useThemeHandlers({
    showToast: vi.fn(),
    addTheme: async (value) => { await createAnnualTheme(value); return true; },
    updateTheme: async (value) => { await updateAnnualTheme(value); return true; },
    deleteTheme: vi.fn(async () => true),
    confirm: vi.fn(async () => true),
  });
  return <AnnualThemeCrudModal isOpen onClose={vi.fn()} onSave={handlers.handleSaveTheme} editingTheme={editingTheme} />;
}

describe('AnnualThemeCrudModal — validasi dan kegagalan simpan', () => {
  it.each([
    { mode: 'tambah', editingTheme: null, action: 'createTheme', submit: 'Tambah Tema' },
    { mode: 'ubah', editingTheme: theme, action: 'updateTheme', submit: 'Simpan Tema' },
  ])('mengirim request $action untuk mode $mode melalui handler tema', async ({ editingTheme, action, submit }) => {
    const requests: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ url: String(input), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return new Response(JSON.stringify({ success: true, id: 'theme-server' }), { status: 200 });
    }));
    render(<ThemeSaveHarness editingTheme={editingTheme} />);
    fireEvent.change(screen.getByLabelText(/Nama Tema/), { target: { value: 'Tema Januari Baru' } });
    fireEvent.change(screen.getByLabelText(/Tanggal Mulai/), { target: { value: '2027-01-01' } });
    fireEvent.change(screen.getByLabelText(/Tanggal Selesai/), { target: { value: '2027-01-31' } });
    fireEvent.click(screen.getByRole('button', { name: submit }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]?.url).toMatch(new RegExp(`/api/v1/admin/${action}$`));
    expect(requests[0]?.body).toMatchObject({
      action, data: { name: 'Tema Januari Baru', date_start: '2027-01-01', date_end: '2027-01-31', color: '#00918e' },
    });
    if (editingTheme) expect(requests[0]?.body.id).toBe(editingTheme.id);
    else expect(requests[0]?.body).not.toHaveProperty('id');
  });

  it('menghubungkan pesan validasi ke nama dan kedua tanggal', () => {
    const onSave = vi.fn(async () => true);
    render(<AnnualThemeCrudModal isOpen onClose={vi.fn()} onSave={onSave} editingTheme={null} />);

    fireEvent.click(screen.getByRole('button', { name: 'Tambah Tema' }));

    const name = screen.getByLabelText(/Nama Tema/);
    const start = screen.getByLabelText(/Tanggal Mulai/);
    const end = screen.getByLabelText(/Tanggal Selesai/);
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('Nama tema wajib diisi');
    expect(start).toHaveAttribute('aria-invalid', 'true');
    expect(start).toHaveAccessibleDescription('Tanggal mulai wajib diisi');
    expect(end).toHaveAttribute('aria-invalid', 'true');
    expect(end).toHaveAccessibleDescription('Tanggal selesai wajib diisi');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('mengumumkan rentang tanggal terbalik pada field tanggal selesai', () => {
    render(<AnnualThemeCrudModal isOpen onClose={vi.fn()} onSave={vi.fn(async () => true)} editingTheme={theme} />);
    const end = screen.getByLabelText(/Tanggal Selesai/);
    fireEvent.change(end, { target: { value: '2026-12-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Tema' }));

    expect(end).toHaveAttribute('aria-invalid', 'true');
    expect(end).toHaveAccessibleDescription('Tanggal selesai tidak boleh sebelum tanggal mulai');

    fireEvent.change(end, { target: { value: '2027-01-31' } });
    expect(end).not.toHaveAttribute('aria-invalid');
    expect(end).not.toHaveAttribute('aria-describedby');
  });

  it('membuka kembali aksi simpan setelah onSave melempar, lalu bisa mencoba lagi', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('Koneksi terputus')).mockResolvedValueOnce(true);
    const onClose = vi.fn();
    render(<AnnualThemeCrudModal isOpen onClose={onClose} onSave={onSave} editingTheme={theme} />);
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Tema' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal menyimpan tema. Coba lagi.');
    expect(screen.getByRole('button', { name: 'Simpan Tema' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Batal' })).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Simpan Tema' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
