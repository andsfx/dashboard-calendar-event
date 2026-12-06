import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { EventAreaManagerModal } from '../EventAreaManagerModal';
import { createEventArea, fetchAllEventAreas } from '../../../utils/domainApi';

/**
 * Regresi form area admin: metadata ruang harus bisa diisi sekali di form dan
 * diteruskan ke aksi create dengan nama snake_case yang dipahami server.
 * Kapasitas diketik sebagai teks (input number) tetapi dikirim sebagai number.
 */
vi.mock('../../../utils/domainApi', () => ({
  createEventArea: vi.fn(),
  deleteEventArea: vi.fn(),
  deleteAreaPhoto: vi.fn(),
  fetchAllEventAreas: vi.fn(),
  fetchAreaPhotos: vi.fn(),
  fetchLocationMapping: vi.fn(),
  applyLocationMapping: vi.fn(),
  updateAreaPhotoOrder: vi.fn(),
  updateEventArea: vi.fn(),
  uploadAreaPhoto: vi.fn(),
}));

const mockFetchAll = vi.mocked(fetchAllEventAreas);
const mockCreate = vi.mocked(createEventArea);

beforeEach(() => {
  mockFetchAll.mockReset();
  mockCreate.mockReset();
  mockFetchAll.mockResolvedValue([]);
  mockCreate.mockResolvedValue({
    id: 'era_new', name: 'Atrium', description: '', coverPhotoUrl: '',
    sortOrder: 0, isActive: true, photoCount: 0, capacity: 500, spaceType: 'indoor',
  });
});

describe('EventAreaManagerModal — metadata ruang', () => {
  it('mengirim kapasitas dan tipe ruang saat membuat area', async () => {
    render(<EventAreaManagerModal />);

    await screen.findByText('Area Baru');
    fireEvent.change(screen.getByLabelText(/Nama Area/), { target: { value: 'Atrium' } });
    fireEvent.change(screen.getByLabelText(/Kapasitas area/), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/Tipe ruang area/), { target: { value: 'indoor' } });
    fireEvent.click(screen.getByRole('button', { name: /Buat Area/ }));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate).toHaveBeenCalledWith('Atrium', '', undefined, {
      capacity: 500,
      spaceType: 'indoor',
    });
  });

  it('menolak kapasitas pecahan sebelum memanggil API', async () => {
    render(<EventAreaManagerModal />);

    await screen.findByText('Area Baru');
    fireEvent.change(screen.getByLabelText(/Nama Area/), { target: { value: 'Atrium' } });
    fireEvent.change(screen.getByLabelText(/Kapasitas area/), { target: { value: '1.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Buat Area/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/bilangan bulat/i);
    expect(mockCreate).not.toHaveBeenCalled();
  });
});
