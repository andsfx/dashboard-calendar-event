import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { EventItem, HolidayItem } from '../../../types';
import { DashboardCalendarView } from '../DashboardCalendarView';

const dateStr = '2026-12-25';
const holiday: HolidayItem = {
  id: '1', dateStr, tanggal: dateStr, day: 'Jumat', month: 'Desember',
  name: 'Hari Raya Natal', type: 'libur_nasional', description: '',
};

function renderCalendar(count: number, holidays = [holiday]) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 15));
  const events = Array.from({ length: count }, (_, index): EventItem => ({
    id: String(index), rowIndex: index, dateStr, tanggal: dateStr, day: 'Jumat', month: 'Desember',
    acara: `Pameran ${index}`, jam: '', lokasi: '', eo: '', pic: '', phone: '', keterangan: '',
    category: '', categories: [], priority: 'medium', eventModel: '', eventNominal: '',
    eventModelNotes: '', status: 'upcoming',
  }));
  return render(<DashboardCalendarView events={events} holidays={holidays} onDetail={vi.fn()} />);
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([0, 1, 2, 3, 4])('membuka hari libur dengan %i event dan mengembalikan fokus', async count => {
  const user = userEvent.setup();
  renderCalendar(count);
  const trigger = screen.getByRole('button', { name: /25 Desember 2026.*Libur Nasional.*Hari Raya Natal/ });
  expect(trigger).toHaveTextContent('Libur');
  trigger.focus();
  await user.keyboard(count % 2 ? ' ' : '{Enter}');
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('Hari Raya Natal')).toBeVisible();
  expect(dialog.getByText('Libur Nasional')).toBeVisible();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(trigger).toHaveFocus());
  if (count === 4) {
    await user.click(screen.getByRole('button', { name: '+1 event lain' }));
    expect(within(screen.getByRole('dialog')).getByText('Pameran 3')).toBeVisible();
  }
});

it('menyebut kedua jenis libur pada tanggal yang sama dan bisa diketuk', async () => {
  const user = userEvent.setup();
  renderCalendar(0, [holiday, { ...holiday, id: '2', name: 'Cuti Natal', type: 'cuti_bersama' }]);
  const trigger = screen.getByRole('button', { name: /Hari Raya Natal.*Cuti Bersama.*Cuti Natal/ });
  expect(trigger).toHaveTextContent('Libur');
  expect(trigger).toHaveTextContent('Cuti');
  await user.pointer([{ keys: '[TouchA]', target: trigger }]);
  expect(within(screen.getByRole('dialog')).getByText('Cuti Natal')).toBeVisible();
});

it('menampilkan petunjuk dan fokus gulir hanya saat kisi lebih lebar dari wadah', () => {
  let resize = () => {};
  vi.stubGlobal('ResizeObserver', class {
    constructor(private callback: () => void) {}
    observe(element: Element) {
      if (element.getAttribute('aria-label') === 'Kalender bulanan') resize = this.callback;
    }
    disconnect() {}
    unobserve() {}
  });
  renderCalendar(0);
  const grid = screen.getByRole('region', { name: 'Kalender bulanan' });
  const hint = 'Geser untuk melihat hari lainnya';
  Object.defineProperty(grid, 'scrollWidth', { value: 720 });
  Object.defineProperty(grid, 'clientWidth', { value: 358, configurable: true });
  act(() => resize());
  expect(screen.getByText(hint)).toBeVisible();
  expect(grid).toHaveAttribute('tabindex', '0');
  Object.defineProperty(grid, 'clientWidth', { value: 720 });
  act(() => resize());
  expect(screen.queryByText(hint)).not.toBeInTheDocument();
  expect(grid).not.toHaveAttribute('tabindex');
});
