import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { CommunityEventAreas } from '../CommunityEventAreas';
import { fetchAreaPhotos } from '../../../utils/domainApi';
import type { AreaPhoto, EventArea } from '../../../types';

vi.mock('../../../utils/domainApi', () => ({ fetchAreaPhotos: vi.fn() }));

const area: EventArea = {
  id: 'area-focus', name: 'Panggung', description: '', coverPhotoUrl: '/panggung.jpg',
  isActive: true, sortOrder: 0, photoCount: 1,
};
const photo: AreaPhoto = {
  id: 'photo-focus', areaId: area.id, url: '/panggung.jpg', caption: 'Panggung', sortOrder: 0,
};

let root: HTMLDivElement;

beforeEach(() => {
  vi.mocked(fetchAreaPhotos).mockReset();
  root = document.createElement('div');
  root.id = 'root';
  document.body.append(root);
});

afterEach(() => {
  cleanup();
  root.remove();
});

describe('modal foto area selama fetch', () => {
  it('menahan fokus saat loading dan gagal, lalu Escape memulihkan pembuka', async () => {
    const { promise, reject: rejectPhotos } = Promise.withResolvers<AreaPhoto[]>();
    vi.mocked(fetchAreaPhotos).mockReturnValue(promise);
    const user = userEvent.setup();
    render(<CommunityEventAreas areas={[area]} />, { container: root });
    const trigger = screen.getByRole('button', { name: 'Lihat 1 foto Panggung' });
    trigger.focus();
    fireEvent.click(trigger);

    const loadingDialog = screen.getByRole('dialog', { name: 'Memuat foto Panggung' });
    expect(loadingDialog).toContainElement(document.activeElement as HTMLElement);
    expect(root).toHaveAttribute('inert');
    expect(root).toHaveAttribute('aria-hidden', 'true');
    await user.tab();
    expect(loadingDialog).toContainElement(document.activeElement as HTMLElement);
    await user.tab({ shift: true });
    expect(loadingDialog).toContainElement(document.activeElement as HTMLElement);

    await act(async () => rejectPhotos(new Error('Foto gagal dimuat')));
    const errorDialog = screen.getByRole('alertdialog', { name: 'Foto Panggung gagal dimuat' });
    expect(errorDialog).toBe(loadingDialog);
    expect(errorDialog).toContainElement(document.activeElement as HTMLElement);
    expect(errorDialog).toHaveAccessibleDescription(/Foto Panggung belum bisa dimuat/);
    expect(root).toHaveAttribute('inert');
    const controls = within(errorDialog).getAllByRole('button');
    for (let index = 0; index <= controls.length; index += 1) {
      await user.tab();
      expect(errorDialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let index = 0; index <= controls.length; index += 1) {
      await user.tab({ shift: true });
      expect(errorDialog).toContainElement(document.activeElement as HTMLElement);
    }

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(root).not.toHaveAttribute('inert');
    expect(root).not.toHaveAttribute('aria-hidden');
    expect(trigger).toHaveFocus();
  });

  it('Escape menutup loading dan hasil fetch terlambat tidak membuka ulang modal', async () => {
    const { promise, resolve: resolvePhotos } = Promise.withResolvers<AreaPhoto[]>();
    vi.mocked(fetchAreaPhotos).mockReturnValue(promise);
    const user = userEvent.setup();
    render(<CommunityEventAreas areas={[area]} />, { container: root });
    const trigger = screen.getByRole('button', { name: 'Lihat 1 foto Panggung' });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Memuat foto Panggung' });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(root).not.toHaveAttribute('inert');

    await act(async () => resolvePhotos([photo]));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(root).not.toHaveAttribute('inert');

    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Foto: Panggung' })).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
  });
});
