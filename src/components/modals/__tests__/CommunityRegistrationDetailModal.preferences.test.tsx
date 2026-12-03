import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, expect, it, vi } from 'vitest';
import { CommunityRegistrationDetailModal } from '../CommunityRegistrationDetailModal';
import type { CommunityRegistration } from '../../../types';

function makeRegistration(overrides: Partial<CommunityRegistration> = {}): CommunityRegistration {
  return {
    id: 'reg-17',
    communityName: 'Komunitas Musik',
    communityType: 'Musik',
    pic: 'Dina',
    phone: '081234567890',
    email: '',
    instagram: '',
    description: '',
    preferredDate: '',
    status: 'pending',
    adminNote: '',
    createdAt: '2026-11-01T00:00:00Z',
    organizationType: 'community',
    organizationName: 'Komunitas Musik',
    typeSpecificData: {},
    proposalFileUrl: '',
    proposalFileName: '',
    proposalFileSize: 0,
    ...overrides,
  };
}

function renderDetail(registration: CommunityRegistration) {
  render(
    <CommunityRegistrationDetailModal
      isOpen
      onClose={vi.fn()}
      registration={registration}
      onUpdateStatus={vi.fn().mockResolvedValue(true)}
    />,
  );
}

describe('CommunityRegistrationDetailModal — submitted preferences', () => {
  it('shows the preferred area and readable support labels', () => {
    renderDetail(makeRegistration({
      preferredAreaId: 'area-4',
      preferredAreaName: 'Atrium Timur',
      supportNeeds: ['promotion', 'sponsor_connection'],
    }));

    expect(screen.getByText('Preferensi area')).toBeInTheDocument();
    expect(screen.getByText('Atrium Timur')).toBeInTheDocument();
    expect(screen.getByText('Kebutuhan dukungan')).toBeInTheDocument();
    expect(screen.getByText('Promosi acara, Koneksi sponsor')).toBeInTheDocument();
  });

  it('identifies a missing area name by id and omits preference sections for legacy rows', () => {
    renderDetail(makeRegistration({ preferredAreaId: 'area-gone' }));
    expect(screen.getByText('Area tidak tersedia (ID: area-gone)')).toBeInTheDocument();
    expect(screen.queryByText('Kebutuhan dukungan')).not.toBeInTheDocument();
  });
});
