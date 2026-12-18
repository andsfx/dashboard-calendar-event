import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { CommunityGallery } from '../CommunityGallery';
import { CommunityNews } from '../CommunityNews';
import { CommunityContact } from '../CommunityContact';
import * as domainApi from '../../../utils/domainApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Community sections — P1-30(d) RevealSection & P1-27 Instagram URL/sandbox', () => {
  it('CommunityGallery: elemen interaktif di luar .reveal-stage, judul tetap di dalam', () => {
    render(
      <MemoryRouter>
        <CommunityGallery
          albums={[
            {
              id: 'a1',
              slug: 'album-1',
              name: 'Album Satu',
              eventId: 'e1',
              coverPhotoUrl: 'https://example.com/1.jpg',
              photoCount: 3,
              eventDate: '2026-10-01',
            } as never,
          ]}
        />
      </MemoryRouter>,
    );

    expect(document.querySelector('.reveal-stage')).not.toBeNull();
    for (const el of document.querySelectorAll('a, button, iframe')) {
      expect(el.closest('.reveal-stage')).toBeNull();
    }
  });

  it('CommunityGallery: menolak URL bukan instagram.com dan mendukung /reel/ dengan iframe sandbox', () => {
    // Pastikan IntersectionObserver langsung memicu visible
    vi.stubGlobal('IntersectionObserver', class {
      cb: IntersectionObserverCallback;
      constructor(cb: IntersectionObserverCallback) { this.cb = cb; }
      observe(el: Element) { this.cb([{ isIntersecting: true, target: el } as IntersectionObserverEntry], this as never); }
      disconnect() {}
      unobserve() {}
      takeRecords() { return []; }
      root = null;
      rootMargin = '';
      thresholds = [];
    });

    render(
      <MemoryRouter>
        <CommunityGallery
          albums={[]}
          instagramPosts={[
            'https://evil-instagram.com/p/HACK123/',
            'https://www.instagram.com/reel/REEL456/',
          ]}
        />
      </MemoryRouter>,
    );

    // URL jahat jatuh ke fallback @metmalbekasi
    expect(screen.getByText(/Lihat di Instagram @metmalbekasi/i)).toBeInTheDocument();
    // /reel/ ter-embed dengan src /reel/REEL456/embed/captioned dan punya sandbox
    const iframe = screen.getByTitle('Instagram post');
    expect(iframe).toHaveAttribute('src', 'https://www.instagram.com/reel/REEL456/embed/captioned');
    expect(iframe).toHaveAttribute('sandbox');
    expect(iframe.getAttribute('sandbox')).toContain('allow-scripts');
  });

  it('CommunityNews: elemen interaktif di luar .reveal-stage, judul tetap di dalam', async () => {
    vi.spyOn(domainApi, 'fetchNewsArticles').mockResolvedValueOnce([
      {
        id: 'n1',
        slug: 'berita-1',
        title: 'Berita Satu',
        excerpt: 'Ringkasan',
        content: 'Isi',
        createdAt: '2026-10-01T00:00:00Z',
        published: true,
      } as never,
    ]);

    render(
      <MemoryRouter>
        <CommunityNews />
      </MemoryRouter>,
    );

    await screen.findByText('Berita Satu');
    expect(document.querySelector('.reveal-stage')).not.toBeNull();
    for (const el of document.querySelectorAll('a, button')) {
      expect(el.closest('.reveal-stage')).toBeNull();
    }
  });

  it('CommunityContact: tautan kontak di luar .reveal-stage, judul tetap di dalam', () => {
    render(
      <MemoryRouter>
        <CommunityContact />
      </MemoryRouter>,
    );

    expect(document.querySelector('.reveal-stage')).not.toBeNull();
    for (const el of document.querySelectorAll('a, button')) {
      expect(el.closest('.reveal-stage')).toBeNull();
    }
  });
});
