import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AdminSidebar } from '../AdminSidebar';
import type { Permissions } from '../../../hooks/usePermission';

const PERMS: Permissions = {
  role: 'superadmin',
  canViewEvents: true,
  canManageEvents: true,
  canViewDrafts: true,
  canManageDrafts: true,
  canViewSurveys: true,
  canManageSurveys: true,
  canViewTenantSurveys: true,
  canManageTenantSurveys: true,
  canViewRegistrations: true,
  canManageRegistrations: true,
  canViewSponsors: true,
  canManageSponsors: true,
  canViewUsers: true,
  canManageUsers: true,
  canViewActivityLog: true,
  canManageSettings: true,
  canViewLetters: true,
  canManageLetters: true,
  canViewInsights: true,
  canViewExhibitions: true,
  canManageExhibitions: true,
} as Permissions;

describe('AdminSidebar — P1-30(a) mobile drawer SheetTitle & aria-controls', () => {
  it('hamburger aria-controls menunjuk ke mobile drawer dan drawer memiliki SheetTitle', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AdminSidebar
          isDark={false}
          onToggleDark={vi.fn()}
          onLogout={vi.fn()}
          permissions={PERMS}
          onOpenInstagramSettings={vi.fn()}
          onOpenAlbumManager={vi.fn()}
          onOpenLetterPicker={vi.fn()}
          onOpenNewsManager={vi.fn()}
          onOpenSponsorManager={vi.fn()}
          onOpenEventAreaManager={vi.fn()}
        />
      </MemoryRouter>,
    );

    const hamburger = screen.getByRole('button', { name: /Buka menu/i });
    const targetId = hamburger.getAttribute('aria-controls');
    expect(targetId).toBeTruthy();
    // Tidak boleh menunjuk ke desktop <aside> yang hidden di mobile
    const desktopAside = document.querySelector('aside');
    expect(desktopAside?.id).not.toBe(targetId);

    await user.click(hamburger);
    const dialog = await screen.findByRole('dialog');
    expect(dialog.id).toBe(targetId);
    // SheetTitle terpasang untuk aksesibilitas dialog
    expect(dialog.querySelector('[data-slot="sheet-title"]')).toBeInTheDocument();
  });
});
