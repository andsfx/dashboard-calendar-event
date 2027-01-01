import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SurveyPage from '../SurveyPage';
import TenantSurveyPublicPage from '../TenantSurveyPublicPage';
import TenantSurveyEventPicker from '../TenantSurveyEventPicker';

afterEach(() => { vi.unstubAllGlobals(); });

describe('Metadata formulir survei publik', () => {
  it.each([
    { path: '/survey/event-1', route: '/survey/:eventId', Component: SurveyPage, title: 'Survei kepuasan event - Metropolitan Mall Bekasi', description: 'Bagikan penilaian kamu tentang acara, fasilitas, dan pelayanan di Metropolitan Mall Bekasi.' },
    { path: '/tenant-survey/event-1', route: '/tenant-survey/:eventId', Component: TenantSurveyPublicPage, title: 'Survei tenant - Metropolitan Mall Bekasi', description: 'Isi penilaian perubahan kunjungan dan penjualan tenant setelah event di Metropolitan Mall Bekasi.' },
    { path: '/tenant-survey', route: '/tenant-survey', Component: TenantSurveyEventPicker, title: 'Pilih event survei tenant - Metropolitan Mall Bekasi', description: 'Pilih event dengan survei tenant aktif di Metropolitan Mall Bekasi untuk mulai mengisi penilaian.' },
  ])('memberi judul dan deskripsi untuk $path sejak memuat, lalu memulihkan metadata', ({ path, route, Component, title, description }) => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    document.title = 'Halaman sebelumnya';
    let previousDescription = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!previousDescription) {
      previousDescription = document.createElement('meta');
      previousDescription.name = 'description';
      document.head.appendChild(previousDescription);
    }
    previousDescription.content = 'Deskripsi sebelumnya';
    const { unmount } = render(<MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={<Component />} /></Routes></MemoryRouter>);
    expect(document.title).toBe(title);
    expect(previousDescription).toHaveAttribute('content', description);
    unmount();
    expect(document.title).toBe('Halaman sebelumnya');
    expect(previousDescription).toHaveAttribute('content', 'Deskripsi sebelumnya');
  });
});
