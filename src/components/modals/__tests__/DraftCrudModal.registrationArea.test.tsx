import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DraftCrudModal } from '../DraftCrudModal';
import type { DraftEventItem, EventArea } from '../../../types';
import { fetchEventAreas } from '../../../utils/domainApi';

vi.mock('../../../utils/domainApi', () => ({ fetchEventAreas: vi.fn() }));

const activeArea: EventArea = {
  id: 'area-4', name: 'Atrium Timur', description: '', coverPhotoUrl: '', sortOrder: 1, isActive: true,
};

function makePrefillDraft(areaId = activeArea.id): DraftEventItem {
  return {
    id: '', rowIndex: 0,
    dateStr: '', tanggal: '', day: '', jam: '',
    acara: 'Komunitas Musik', lokasi: 'Atrium Timur', eo: 'Komunitas Musik',
    pic: 'Dina', phone: '081234567890', keterangan: '',
    month: '', category: 'Umum', categories: [], priority: 'medium',
    eventModel: 'free', eventNominal: '', eventModelNotes: '',
    internalNote: 'Dari pendaftaran: Komunitas Musik (reg-17)',
    progress: 'draft', published: false, deleted: false,
    organizationId: 'reg-17', areaId,
  };
}

function renderPrefillDraft(onSave: (draft: Partial<DraftEventItem>) => Promise<boolean>) {
  render(
    <DraftCrudModal
      isOpen
      onClose={vi.fn()}
      onSave={onSave}
      editingDraft={makePrefillDraft()}
      events={[]}
      eventAreas={[activeArea]}
      draftEvents={[]}
    />,
  );
}

function completeRequiredFields() {
  fireEvent.change(screen.getByLabelText(/Tanggal/), { target: { value: '2027-01-15' } });
  fireEvent.change(screen.getByRole('textbox', { name: /^Nama event\b/ }), { target: { value: 'Pentas Komunitas' } });
  expect(screen.getByRole('button', { name: 'Hapus kategori Umum' })).toBeInTheDocument();
}

describe('DraftCrudModal — registration area preference', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps an active preferred area in the form and saves its FK', async () => {
    vi.mocked(fetchEventAreas).mockResolvedValue([activeArea]);
    const onSave = vi.fn().mockResolvedValue(true);
    renderPrefillDraft(onSave);

    await waitFor(() => expect(screen.getByLabelText('Area (opsional)')).toHaveValue('area-4'));
    completeRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Tambah draf event' }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      areaId: 'area-4',
      lokasi: 'Atrium Timur',
      organizationId: 'reg-17',
    }));
  });

  it('drops an unavailable preferred FK, shows why, and retains the location context', async () => {
    vi.mocked(fetchEventAreas).mockResolvedValue([]);
    const onSave = vi.fn().mockResolvedValue(true);
    renderPrefillDraft(onSave);

    expect(await screen.findByRole('status')).toHaveTextContent(/sudah tidak aktif/);
    expect(screen.getByLabelText(/^Lokasi\b/)).toHaveValue('Atrium Timur');
    completeRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Tambah draf event' }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      areaId: null,
      lokasi: 'Atrium Timur',
      organizationId: 'reg-17',
    }));
  });
});
