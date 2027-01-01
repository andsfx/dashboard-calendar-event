import { describe, it, expect, vi } from 'vitest';
import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { PublicSiteHeader } from '../PublicSiteHeader';
import {
  PUBLIC_PRIMARY_LINKS,
  PUBLIC_SECONDARY_LINKS,
  isPublicNavActive,
} from '../publicNav';

interface RenderOptions {
  path?: string;
  isDark?: boolean;
  actions?: ReactNode;
  sectionLinks?: ReadonlyArray<{ label: string; href: string }>;
  /** Tombol navigasi di luar header: menguji perubahan pathname tanpa klik item panel. */
  withProbe?: boolean;
}

function NavProbe() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate('/news')}>
      Pindah ke berita
    </button>
  );
}

function renderHeader({
  path = '/gallery',
  isDark = false,
  actions,
  sectionLinks,
  withProbe = false,
}: RenderOptions = {}) {
  const onToggleDark = vi.fn();
  const result = render(
    <MemoryRouter initialEntries={[path]}>
      <PublicSiteHeader
        isDark={isDark}
        onToggleDark={onToggleDark}
        actions={actions}
        sectionLinks={sectionLinks}
      />
      {withProbe && <NavProbe />}
    </MemoryRouter>,
  );
  return { ...result, onToggleDark };
}

async function openPanel(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Buka menu' }));
  return screen.getByRole('navigation', { name: 'Navigasi menu' });
}

describe('PublicSiteHeader', () => {
  it('menandai Galeri aktif pada /gallery dan /gallery/:slug, tidak pada /news', () => {
    const gallery = renderHeader({ path: '/gallery' });
    expect(within(screen.getByRole('navigation', { name: 'Navigasi utama' })).getByRole('link', { name: 'Galeri' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    gallery.unmount();

    const album = renderHeader({ path: '/gallery/album-x' });
    expect(within(screen.getByRole('navigation', { name: 'Navigasi utama' })).getByRole('link', { name: 'Galeri' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    album.unmount();

    renderHeader({ path: '/news' });
    expect(within(screen.getByRole('navigation', { name: 'Navigasi utama' })).getByRole('link', { name: 'Galeri' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(within(screen.getByRole('navigation', { name: 'Navigasi utama' })).getByRole('link', { name: 'Berita' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('menandai Jadwal Event aktif pada /events/:id dengan tepat satu aria-current', () => {
    renderHeader({ path: '/events/evt-1' });

    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Jadwal Event' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const current = within(screen.getByRole('banner'))
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
  });

  it('merender CTA Ajukan event ke /daftar dan menghilangkannya di /daftar', async () => {
    const user = userEvent.setup();
    const gallery = renderHeader({ path: '/gallery' });
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Ajukan event' })).toHaveAttribute(
      'href',
      '/daftar',
    );
    gallery.unmount();

    renderHeader({ path: '/daftar' });
    expect(screen.queryByRole('link', { name: 'Ajukan event' })).toBeNull();

    const panel = await openPanel(user);
    expect(within(panel).queryByRole('link', { name: 'Ajukan event' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Ajukan event' })).toBeNull();
  });

  it('memanggil onToggleDark dan memakai label toggle berbahasa Indonesia', async () => {
    const user = userEvent.setup();
    const light = renderHeader({ path: '/gallery' });

    const toggle = screen.getByRole('button', { name: 'Mode gelap' });
    await user.click(toggle);
    expect(light.onToggleDark).toHaveBeenCalledTimes(1);
    light.unmount();

    renderHeader({ path: '/gallery', isDark: true });
    expect(screen.getByRole('button', { name: 'Mode terang' })).toBeInTheDocument();
  });

  it('membuka panel Menu dengan semua tujuan, Escape menutup dan mengembalikan fokus', async () => {
    const user = userEvent.setup();
    renderHeader({ path: '/gallery' });

    const menuButton = screen.getByRole('button', { name: 'Buka menu' });
    expect(menuButton).toHaveTextContent('Menu');
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(menuButton).toHaveAttribute('aria-controls', 'public-site-nav');

    await user.click(menuButton);

    expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('navigation', { name: 'Navigasi menu' });
    expect(panel).toHaveAttribute('id', 'public-site-nav');

    for (const link of [...PUBLIC_PRIMARY_LINKS, ...PUBLIC_SECONDARY_LINKS]) {
      const item = within(panel).getByRole('link', { name: link.label });
      expect(item).toHaveAttribute('href', link.to);
      // Target sentuh minimum 44 px.
      expect(item).toHaveClass('min-h-11');
    }
    expect(within(panel).getByRole('link', { name: 'Jadwal Event' })).toHaveFocus();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('navigation', { name: 'Navigasi menu' })).toBeNull();
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(menuButton).toHaveFocus();
  });

  it('menutup panel dan dropdown saat pathname berubah', async () => {
    const user = userEvent.setup();
    renderHeader({ path: '/gallery', withProbe: true });

    await openPanel(user);
    await user.click(screen.getByRole('button', { name: /Jelajahi/ }));
    expect(screen.getByRole('group', { name: 'Jelajahi' })).toBeInTheDocument();

    // fireEvent tidak memindahkan fokus, jadi dropdown hanya bisa tertutup oleh
    // perubahan pathname (bukan oleh listener fokus NavDropdown).
    fireEvent.click(screen.getByRole('button', { name: 'Pindah ke berita' }));

    expect(screen.queryByRole('navigation', { name: 'Navigasi menu' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Jelajahi' })).toBeNull();
  });

  it('merender actions dan sectionLinks sebagai anchor', async () => {
    const user = userEvent.setup();
    renderHeader({
      path: '/events',
      actions: <button type="button">Unduh PDF</button>,
      sectionLinks: [
        { label: 'Sorotan', href: '#featured' },
        { label: 'Kalender', href: '#calendar' },
      ],
    });

    expect(screen.getByRole('button', { name: 'Unduh PDF' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Navigasi utama' })).getByRole('link', { name: 'Sorotan' })).toHaveAttribute(
      'href',
      '#featured',
    );
    expect(within(screen.getByRole('navigation', { name: 'Navigasi utama' })).getByRole('link', { name: 'Kalender' })).toHaveAttribute(
      'href',
      '#calendar',
    );

    const panel = await openPanel(user);
    expect(within(panel).getByText('Di halaman ini')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Sorotan' })).toHaveAttribute(
      'href',
      '#featured',
    );
    expect(within(panel).getByRole('link', { name: 'Kalender' })).toHaveAttribute(
      'href',
      '#calendar',
    );
  });

  it.each([
    {
      name: 'dua pintasan langsung',
      sectionLinks: [
        { label: 'Kalender', href: '#calendar' },
        { label: 'Sorotan', href: '#featured' },
      ],
      sectionControls: ['Kalender', 'Sorotan'],
    },
    {
      name: 'menu tiga pintasan',
      sectionLinks: [
        { label: 'Agenda terdekat', href: '#agenda' },
        { label: 'Area & Fasilitas', href: '#areas' },
        { label: 'FAQ', href: '#faq' },
      ],
      sectionControls: ['Di halaman ini'],
    },
  ])('menelusuri $name setelah navigasi utama dan sebelum aksi halaman', async ({ sectionLinks, sectionControls }) => {
    const user = userEvent.setup();
    renderHeader({
      path: '/events',
      actions: <button type="button">Unduh PDF</button>,
      sectionLinks,
    });
    const nav = within(screen.getByRole('navigation', { name: 'Navigasi utama' }));
    const expectedControls = [
      screen.getByRole('link', { name: 'Beranda Metropolitan Mall Bekasi' }),
      ...PUBLIC_PRIMARY_LINKS.map(({ label }) => nav.getByRole('link', { name: label })),
      nav.getByRole('button', { name: 'Jelajahi' }),
      ...sectionControls.map((name) => nav.getByRole(name === 'Di halaman ini' ? 'button' : 'link', { name })),
      screen.getByRole('button', { name: 'Unduh PDF' }),
      screen.getByRole('button', { name: 'Mode gelap' }),
      screen.getByRole('link', { name: 'Ajukan event' }),
    ];

    for (const control of expectedControls) {
      await user.tab();
      expect(control).toHaveFocus();
    }
  });

  it('menelusuri panel mobile sesuai kelompok tujuan lalu mengembalikan fokus melalui Escape', async () => {
    const user = userEvent.setup();
    const sectionLinks = [
      { label: 'Kalender', href: '#calendar' },
      { label: 'Sorotan', href: '#featured' },
    ];
    renderHeader({ path: '/events', sectionLinks });
    const panel = await openPanel(user);
    const links = within(panel).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      ...PUBLIC_PRIMARY_LINKS.map(({ label }) => label),
      ...PUBLIC_SECONDARY_LINKS.map(({ label }) => label),
      ...sectionLinks.map(({ label }) => label),
      'Ajukan event',
    ]);

    for (const [index, link] of links.entries()) {
      if (index > 0) await user.tab();
      expect(link).toHaveFocus();
    }
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Navigasi menu' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buka menu' })).toHaveFocus();
  });

  it('menandai rute sekunder aktif di bar dan di dalam dropdown', async () => {
    const user = userEvent.setup();
    renderHeader({ path: '/sponsor' });

    // Bar desktop: tidak ada link primer yang aktif, jadi lokasi harus terbaca
    // dari trigger `Jelajahi`.
    const trigger = screen.getByRole('button', { name: /Jelajahi/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(
      within(screen.getByRole('navigation', { name: 'Navigasi utama' }))
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page'),
    ).toHaveLength(0);

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const group = screen.getByRole('group', { name: 'Jelajahi' });
    expect(within(group).getByRole('link', { name: 'Sponsor' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(group).getByRole('link', { name: 'Dokumentasi' })).not.toHaveAttribute(
      'aria-current',
    );

    // Escape menutup panel dan mengembalikan fokus ke trigger.
    await user.keyboard('{Escape}');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole('group', { name: 'Jelajahi' })).not.toBeInTheDocument();
  });

  it('tidak memuat em dash atau en dash di teks header', async () => {
    const user = userEvent.setup();
    renderHeader({
      path: '/events',
      actions: <button type="button">Unduh PDF</button>,
      sectionLinks: [{ label: 'Sorotan', href: '#featured' }],
    });
    await openPanel(user);

    expect(screen.getByRole('banner').textContent ?? '').not.toMatch(/[\u2013\u2014]/);
  });
});

describe('isPublicNavActive', () => {
  it('memakai exact match untuk beranda', () => {
    expect(isPublicNavActive('/', '/')).toBe(true);
    expect(isPublicNavActive('/events', '/')).toBe(false);
    expect(isPublicNavActive('/gallery', '/')).toBe(false);
  });

  it('menandai rute turunan sebagai milik induknya', () => {
    expect(isPublicNavActive('/events', '/events')).toBe(true);
    expect(isPublicNavActive('/events/evt-1', '/events')).toBe(true);
    expect(isPublicNavActive('/gallery/album-x', '/gallery')).toBe(true);
    expect(isPublicNavActive('/news/judul-berita', '/news')).toBe(true);
    expect(isPublicNavActive('/pameran/p-1', '/pameran')).toBe(true);
    expect(isPublicNavActive('/pameran/p-1', '/kolaborasi')).toBe(true);
  });

  it('memberikan tepat satu aria-current="page" pada /pameran/:id untuk Pameran (P1-25b)', () => {
    renderHeader({ path: '/pameran/p-1' });
    const desktopNav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    const activeLinks = desktopNav.querySelectorAll('[aria-current="page"]');
    expect(activeLinks).toHaveLength(1);
    expect(activeLinks[0]).toHaveTextContent('Pameran');
  });

  it('tidak mencocokkan tujuan yang hanya mirip', () => {
    expect(isPublicNavActive('/tenant-survey', '/tenants')).toBe(false);
    expect(isPublicNavActive('/tenant-survey/evt-1', '/tenants')).toBe(false);
    expect(isPublicNavActive('/newsletter', '/news')).toBe(false);
    expect(isPublicNavActive('/events-archive', '/events')).toBe(false);
  });
});
