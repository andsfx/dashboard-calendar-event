import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AdminSidebar } from '../AdminSidebar';
import type { Permissions } from '../../../hooks/usePermission';

const PERMS: Permissions = {
  role: 'superadmin',
  canViewDashboard: true,
  canEditEvents: true,
  canDeleteEvents: true,
  canManageThemes: true,
  canManageSurvey: true,
  canViewSurvey: true,
  canViewTenantSurveyResults: true,
  canExportTenantSurveyAnalytics: true,
  canExport: true,
  canExportSurvey: true,
  canExportTenantSurveyCsv: true,
  isReadOnly: false,
  isEoTenant: false,
  isTenantRelation: false,
  isDemo: false,
  canViewTenantProposals: true,
  canViewTenantParticipations: true,
  canViewThemes: true,
  canViewUsers: true,
  canViewSettings: true,
  canViewSponsorship: true,
  canViewTenantSurveys: true,
  canViewInternalSchedule: true,
  canViewDrafts: true,
  canViewRegistrations: true,
  canViewExhibitions: true,
  canManageSponsorship: true,
  canManageUsers: true,
  canViewActivityLog: true,
  canManageSettings: true,
};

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
