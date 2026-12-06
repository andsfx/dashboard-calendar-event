import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RegistrationForm } from '../CommunityRegistrationForm';
import { fetchEventAreas, submitCommunityRegistration } from '../../../utils/domainApi';
import { ApiError } from '../../../lib/rest';
import type { EventArea } from '../../../types';

vi.mock('../../../utils/domainApi', () => ({
  fetchEventAreas: vi.fn(),
  submitCommunityRegistration: vi.fn(),
  uploadRegistrationAttachment: vi.fn(),
}));

const activeArea: EventArea = {
  id: 'area-active', name: 'Atrium Timur', description: '', coverPhotoUrl: '',
  sortOrder: 1, isActive: true,
};
const inactiveArea: EventArea = { ...activeArea, id: 'area-inactive', name: 'Area Lama', isActive: false };

function renderForm(query = '', areas: EventArea[] | undefined = [activeArea, inactiveArea]) {
  return render(
    <MemoryRouter initialEntries={[`/daftar${query}`]}>
      <RegistrationForm areas={areas} />
    </MemoryRouter>,
  );
}

function chooseCommunity() {
  fireEvent.click(screen.getByRole('radio', { name: /Komunitas/ }));
}

function completeRequiredFields() {
  fireEvent.change(screen.getByLabelText(/Nama komunitas/), { target: { value: 'Komunitas Musik Lokal' } });
  fireEvent.change(screen.getByLabelText(/Tipe komunitas/), { target: { value: 'Musik' } });
  fireEvent.change(screen.getByLabelText(/Nama lengkap PIC/), { target: { value: 'Penguji Lokal' } });
  fireEvent.change(screen.getByLabelText(/Nomor WhatsApp PIC/), { target: { value: '081234567890' } });
  fireEvent.change(screen.getByLabelText(/Alamat email PIC/), { target: { value: 'penguji@example.invalid' } });
  const future = new Date();
  future.setDate(future.getDate() + 30);
  fireEvent.change(screen.getByLabelText(/Rencana tanggal acara/), { target: { value: future.toISOString().slice(0, 10) } });
  fireEvent.change(screen.getByLabelText(/Deskripsi & konsep acara/), { target: { value: 'Pentas musik akustik dan lokakarya terbuka untuk warga sekitar.' } });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchEventAreas).mockResolvedValue([activeArea, inactiveArea]);
  vi.mocked(submitCommunityRegistration).mockResolvedValue({ id: 'crg_preferences' });
});

describe('RegistrationForm preferences', () => {
  it('prefills an active area and requested support, then submits both preferences', async () => {
    renderForm('?area=area-active&dukungan=sponsor_connection');
    chooseCommunity();
    expect(screen.getByLabelText('Area pilihan (opsional)')).toHaveValue(activeArea.id);
    expect(screen.getByRole('checkbox', { name: 'Koneksi sponsor' })).toBeChecked();
    expect(screen.queryByRole('option', { name: inactiveArea.name })).not.toBeInTheDocument();
    completeRequiredFields();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Promosi acara' }));
    fireEvent.submit(screen.getByText('Kirim pengajuan event').closest('form')!);
    await waitFor(() => expect(submitCommunityRegistration).toHaveBeenCalledWith(expect.objectContaining({
      preferredAreaId: activeArea.id, supportNeeds: ['sponsor_connection', 'promotion'],
    })));
  });

  it('lets the applicant clear the area and support prefilled by the URL', async () => {
    renderForm('?area=area-active&dukungan=sponsor_connection');
    chooseCommunity();
    fireEvent.change(screen.getByLabelText('Area pilihan (opsional)'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Koneksi sponsor' }));
    completeRequiredFields();
    fireEvent.submit(screen.getByText('Kirim pengajuan event').closest('form')!);
    await waitFor(() => expect(submitCommunityRegistration).toHaveBeenCalledWith(expect.objectContaining({
      preferredAreaId: null, supportNeeds: [],
    })));
  });

  it.each(['area-inactive', 'area-unknown'])('explains an unavailable URL area %s instead of selecting it', async areaId => {
    renderForm(`?area=${areaId}`);
    expect(await screen.findByText(/Area dari tautan tidak tersedia/)).toBeVisible();
    chooseCommunity();
    expect(screen.getByLabelText('Area pilihan (opsional)')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Area pilihan (opsional)'), { target: { value: activeArea.id } });
    expect(screen.queryByText(/Area dari tautan tidak tersedia/)).not.toBeInTheDocument();
  });

  it('explains unsupported URL support and excludes it from the submission', async () => {
    renderForm('?dukungan=cash_guarantee');
    expect(screen.getByText(/Pilihan dukungan dari tautan tidak dikenali/)).toBeVisible();
    chooseCommunity();
    completeRequiredFields();
    fireEvent.submit(screen.getByText('Kirim pengajuan event').closest('form')!);
    await waitFor(() => expect(submitCommunityRegistration).toHaveBeenCalledWith(expect.objectContaining({ supportNeeds: [] })));
  });

  it('loads active public areas before applying a URL preference', async () => {
    render(<MemoryRouter initialEntries={['/daftar?area=area-active']}><RegistrationForm /></MemoryRouter>);
    chooseCommunity();
    await waitFor(() => expect(screen.getByLabelText('Area pilihan (opsional)')).toHaveValue(activeArea.id));
    expect(fetchEventAreas).toHaveBeenCalledOnce();
    expect(screen.queryByRole('option', { name: inactiveArea.name })).not.toBeInTheDocument();
  });

  it('keeps entered data and associates server validation with the preferred area', async () => {
    vi.mocked(submitCommunityRegistration).mockRejectedValue(new ApiError('Area sudah tidak aktif.', '400', {
      details: { preferred_area_id: 'Pilih area aktif yang lain.' },
    }));
    renderForm('?area=area-active');
    chooseCommunity();
    completeRequiredFields();
    fireEvent.submit(screen.getByText('Kirim pengajuan event').closest('form')!);
    expect(await screen.findByText('Pilih area aktif yang lain.')).toBeVisible();
    expect(screen.getByLabelText('Area pilihan (opsional)')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/Nama komunitas/)).toHaveValue('Komunitas Musik Lokal');
  });
});
