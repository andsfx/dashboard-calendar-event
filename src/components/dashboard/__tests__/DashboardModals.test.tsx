import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { DashboardModals } from '../DashboardModals';
import type { EventItem, DraftEventItem, AnnualTheme, CommunityRegistration } from '../../../types';

const eventCrudPropsSpy = vi.fn();

vi.mock('../../modals/AdminLoginModal', () => ({
  AdminLoginModal: () => null,
}));

vi.mock('../../modals/EventCrudModal', () => ({
  EventCrudModal: (props: Record<string, unknown>) => {
    eventCrudPropsSpy(props);
    return <div data-testid="event-crud-modal" data-open={String(props.isOpen)} />;
  },
}));

vi.mock('../../modals/DraftCrudModal', () => ({
  DraftCrudModal: (props: Record<string, unknown>) => (
    <div data-testid="draft-crud-modal" data-open={String(props.isOpen)} />
  ),
}));

vi.mock('../../modals/AnnualThemeCrudModal', () => ({
  AnnualThemeCrudModal: (props: Record<string, unknown>) => (
    <div data-testid="theme-crud-modal" data-open={String(props.isOpen)} />
  ),
}));

vi.mock('../../modals/DeleteConfirmModal', () => ({
  DeleteConfirmModal: (props: Record<string, unknown>) => (
    <div data-testid="delete-confirm-modal" data-open={String(props.isOpen)} data-has-event={String(Boolean(props.event))} />
  ),
}));

vi.mock('../../modals/EventDetailModal', () => ({
  EventDetailModal: (props: Record<string, unknown>) => (
    <div data-testid="event-detail-modal" data-open={String(props.isOpen)} data-has-event={String(Boolean(props.event))} />
  ),
}));

vi.mock('../../modals/CommunityRegistrationDetailModal', () => ({
  CommunityRegistrationDetailModal: (props: Record<string, unknown>) => (
    <div data-testid="reg-detail-modal" data-open={String(props.isOpen)} data-has-reg={String(Boolean(props.registration))} />
  ),
}));

const sampleEvent = { id: 'ev-1', acara: 'Event 1' } as EventItem;
const sampleDraft = { id: 'dr-1', acara: 'Draft 1' } as DraftEventItem;
const sampleTheme = { id: 'th-1', name: 'Tema 1' } as unknown as AnnualTheme;
const sampleReg = { id: 'reg-1', organizationName: 'Komunitas 1' } as unknown as CommunityRegistration;

const baseProps = {
  showLoginModal: false,
  onCloseLoginModal: vi.fn(),
  onEmailLogin: vi.fn(async () => ({ ok: true })),
  showCrudModal: false,
  onCloseCrudModal: vi.fn(),
  onSave: vi.fn(async () => true),
  onSaveBatch: vi.fn(async () => true),
  editingEvent: null,
  events: [],
  eventAreas: [],
  initialEventData: null,
  organizationOptions: [],
  showDraftModal: false,
  onCloseDraftModal: vi.fn(),
  onSaveDraft: vi.fn(async () => true),
  editingDraft: null,
  draftEvents: [],
  showThemeModal: false,
  onCloseThemeModal: vi.fn(),
  onSaveTheme: vi.fn(async () => true),
  editingTheme: null,
  showDeleteModal: false,
  onCloseDeleteModal: vi.fn(),
  deletingEvent: null,
  onDeleteConfirm: vi.fn(async () => true),
  showDetailModal: false,
  onCloseDetailModal: vi.fn(),
  detailEvent: null,
  isAdmin: true,
  showRegDetail: false,
  onCloseRegDetail: vi.fn(),
  selectedRegistration: null,
  onUpdateRegStatus: vi.fn(async () => true),
  onCreateEventFromRegistration: vi.fn(),
};

describe('DashboardModals — P1-18 & P1-29', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('meneruskan onSaveBatch ke EventCrudModal (P1-18)', async () => {
    const onSaveBatch = vi.fn(async () => true);
    render(<DashboardModals {...baseProps} showCrudModal onSaveBatch={onSaveBatch} />);

    await waitFor(() => {
      expect(screen.getByTestId('event-crud-modal')).toBeInTheDocument();
    });
    expect(eventCrudPropsSpy).toHaveBeenCalledWith(
      expect.objectContaining({ onSaveBatch }),
    );
  });

  it('tetap me-mount ke-6 modal lazy setelah dibuka lalu ditutup (P1-29)', async () => {
    const { rerender } = render(<DashboardModals {...baseProps} />);

    // Sebelum dibuka: belum di-mount (lazy gate)
    expect(screen.queryByTestId('event-crud-modal')).toBeNull();
    expect(screen.queryByTestId('draft-crud-modal')).toBeNull();
    expect(screen.queryByTestId('theme-crud-modal')).toBeNull();
    expect(screen.queryByTestId('delete-confirm-modal')).toBeNull();
    expect(screen.queryByTestId('event-detail-modal')).toBeNull();
    expect(screen.queryByTestId('reg-detail-modal')).toBeNull();

    // Buka semua 6 modal
    rerender(
      <DashboardModals
        {...baseProps}
        showCrudModal
        showDraftModal
        editingDraft={sampleDraft}
        showThemeModal
        editingTheme={sampleTheme}
        showDeleteModal
        deletingEvent={sampleEvent}
        showDetailModal
        detailEvent={sampleEvent}
        showRegDetail
        selectedRegistration={sampleReg}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('event-crud-modal')).toHaveAttribute('data-open', 'true');
      expect(screen.getByTestId('draft-crud-modal')).toHaveAttribute('data-open', 'true');
      expect(screen.getByTestId('theme-crud-modal')).toHaveAttribute('data-open', 'true');
      expect(screen.getByTestId('delete-confirm-modal')).toHaveAttribute('data-open', 'true');
      expect(screen.getByTestId('event-detail-modal')).toHaveAttribute('data-open', 'true');
      expect(screen.getByTestId('reg-detail-modal')).toHaveAttribute('data-open', 'true');
    });

    // Tutup semua 6 modal (termasuk clear deletingEvent/detailEvent/selectedRegistration seperti DashboardPage)
    rerender(<DashboardModals {...baseProps} />);

    expect(screen.getByTestId('event-crud-modal')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('draft-crud-modal')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('theme-crud-modal')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('delete-confirm-modal')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('delete-confirm-modal')).toHaveAttribute('data-has-event', 'true');
    expect(screen.getByTestId('event-detail-modal')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('event-detail-modal')).toHaveAttribute('data-has-event', 'true');
    expect(screen.getByTestId('reg-detail-modal')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('reg-detail-modal')).toHaveAttribute('data-has-reg', 'true');
  });
});
