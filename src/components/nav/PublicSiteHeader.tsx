import { useCallback, useEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Moon, SunMedium, X } from 'lucide-react';
import mallLogo from '../../assets/brand/LOGOMETMAL2016-01.svg';
import { Button } from '../shadcn/button';
import { NavDropdown } from './NavDropdown';
import {
  PUBLIC_CTA,
  PUBLIC_PRIMARY_LINKS,
  PUBLIC_SECONDARY_LINKS,
  isPublicNavActive,
} from './publicNav';

const focusRing = 'ui-focus-ring';

const ACTIVE_LINK = 'text-[var(--brand-tosca-600)] dark:text-[var(--brand-tosca-soft)]';
const IDLE_LINK =
  'text-[var(--wf-ink-muted)] hover:text-[var(--wf-accent)]';
const IDLE_PANEL_LINK =
  'text-[var(--wf-ink-muted)] hover:bg-[var(--wf-board-2)]';
const PANEL_HEADING =
  'px-3.5 pt-3 pb-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--wf-ink-muted)]';

export interface PublicSectionLink {
  label: string;
  href: string;
}

export interface PublicSiteHeaderProps {
  isDark: boolean;
  onToggleDark: () => void;
  /**
   * Aksi lokal halaman, dirender sebelum kontrol global (toggle tema, CTA,
   * tombol menu) agar posisi kontrol global tidak bergeser antar halaman.
   * Maksimal dua tombol pendek: anggaran lebar 1024 px menyisakan 187 px untuk
   * satu aksi dan 65 px untuk dua aksi.
   */
  actions?: ReactNode;
  /**
   * Bar desktop memuat dua pintasan langsung. Lebih dari itu masuk ke
   * menu `Di halaman ini` agar navigasi utama tetap muat di 1024 px.
   */
  sectionLinks?: ReadonlyArray<PublicSectionLink>;
}

/**
 * Header publik bersama untuk seluruh halaman publik.
 *
 * Satu bar 64 px di semua lebar. Nav desktop tampil mulai `lg` (1024 px); di
 * bawahnya semua tujuan ada di panel menu, jadi tidak ada rentang lebar tanpa
 * akses navigasi. Header tidak remount antar rute, sehingga panel dan dropdown
 * ditutup sendiri saat `pathname` berubah.
 */
export function PublicSiteHeader({
  isDark,
  onToggleDark,
  actions,
  sectionLinks,
}: PublicSiteHeaderProps): JSX.Element {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  /** Label dropdown desktop yang terbuka: satu saja pada satu waktu. */
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const panelFirstLinkRef = useRef<HTMLAnchorElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  // Header bertahan antar rute: panel dan dropdown tidak boleh tertinggal terbuka.
  useEffect(() => {
    setMobileOpen(false);
    setOpenMenu(null);
  }, [pathname]);

  // Panel terbuka: fokus pindah ke link pertama, Escape menutup dan
  // mengembalikan fokus ke tombol menu.
  useEffect(() => {
    if (!mobileOpen) return;
    panelFirstLinkRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      closeMobile();
      menuButtonRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, closeMobile]);

  // Klik di luar header atau Tab keluar dari header menutup panel.
  useEffect(() => {
    if (!mobileOpen) return;
    const root = panelRef.current?.parentElement ?? null;
    const onPointerDown = (event: PointerEvent) => {
      if (root?.contains(event.target as Node)) return;
      closeMobile();
    };
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget instanceof Node && root?.contains(event.relatedTarget)) return;
      closeMobile();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, [mobileOpen, closeMobile]);

  const hasSectionLinks = sectionLinks !== undefined && sectionLinks.length > 0;
  // `/daftar` bukan rute beranak, jadi perbandingannya exact.
  const showCta = pathname !== PUBLIC_CTA.to;

  return (
    <header className="ui-dashboard-chrome sticky top-0 z-50 border-b">
      <div
        className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6"
      >
        <Link
          to="/"
          aria-label="Beranda Metropolitan Mall Bekasi"
          className={`inline-flex min-h-11 shrink-0 items-center rounded-full ${focusRing}`}
        >
          {/* alt kosong: nama aksesibel sudah dibawa aria-label pada link. */}
          <img src={mallLogo} alt="" aria-hidden="true" className="h-8 w-auto" />
        </Link>

        <nav aria-label="Navigasi utama" className="hidden shrink-0 items-center gap-1 lg:flex">
          {PUBLIC_PRIMARY_LINKS.map((link) => {
            const active = isPublicNavActive(pathname, link.to);
            return (
              <Link
                key={link.to}
                to={link.to}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-2.5 text-[13px] font-medium transition-colors ${focusRing} ${
                  active ? ACTIVE_LINK : IDLE_LINK
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          <NavDropdown
            label="Jelajahi"
            items={PUBLIC_SECONDARY_LINKS.map((link) => ({
              label: link.label,
              href: link.to,
              route: true,
              active: isPublicNavActive(pathname, link.to),
            }))}
            active={PUBLIC_SECONDARY_LINKS.some((link) => isPublicNavActive(pathname, link.to))}
            pinned
            open={openMenu === 'Jelajahi'}
            onOpenChange={(next) => setOpenMenu(next ? 'Jelajahi' : null)}
          />
          {sectionLinks && sectionLinks.length > 2 ? (
            <NavDropdown
              label="Di halaman ini"
              items={sectionLinks}
              pinned
              open={openMenu === 'Di halaman ini'}
              onOpenChange={(next) => setOpenMenu(next ? 'Di halaman ini' : null)}
            />
          ) : (
            sectionLinks?.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-2.5 text-[13px] font-medium transition-colors ${focusRing} ${IDLE_LINK}`}
              >
                {link.label}
              </a>
            ))
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {actions !== undefined && (
            <div className="flex min-w-0 items-center gap-2">{actions}</div>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            onClick={onToggleDark}
            aria-label={isDark ? 'Mode terang' : 'Mode gelap'}
            className={`h-11! w-11! shrink-0 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)] text-[var(--wf-ink-muted)] shadow-sm transition hover:bg-[var(--wf-board-2)]! hover:text-[var(--wf-ink-muted)]! active:translate-y-0! focus-visible:border-[var(--wf-rule-control)] ${focusRing}`}
          >
            {isDark ? (
              <SunMedium className="size-4" aria-hidden="true" />
            ) : (
              <Moon className="size-4" aria-hidden="true" />
            )}
          </Button>
          {showCta && (
            <Link
              to={PUBLIC_CTA.to}
              className={`ui-btn-primary ${focusRing} hidden min-h-11 shrink-0 items-center rounded-full px-3.5 py-2.5 text-[13px] font-semibold whitespace-nowrap transition sm:inline-flex`}
            >
              {PUBLIC_CTA.label}
            </Link>
          )}
          <Button
            type="button"
            ref={menuButtonRef}
            variant="ghost"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            aria-controls="public-site-nav"
            aria-label={mobileOpen ? 'Tutup menu' : 'Buka menu'}
            className={`h-auto! min-h-11 shrink-0 gap-1.5 rounded-full border border-[var(--wf-rule)] px-3 py-2 text-[13px] font-semibold text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)]! hover:text-[var(--wf-ink-muted)]! aria-expanded:bg-transparent aria-expanded:text-[var(--wf-ink-muted)]! active:translate-y-0! focus-visible:border-[var(--wf-rule-control)] lg:hidden ${focusRing}`}
          >
            {mobileOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Menu className="size-4" aria-hidden="true" />
            )}
            <span>Menu</span>
          </Button>
        </div>
      </div>

      {mobileOpen && (
        <div ref={panelRef} className="mx-auto max-w-7xl px-4 pb-3 sm:px-6 lg:hidden">
          <nav
            id="public-site-nav"
            aria-label="Navigasi menu"
            className="max-h-[calc(100dvh-var(--public-header-height,4rem))] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] p-2 shadow-[0_18px_45px_rgba(22,33,27,0.14)]"
          >
            <div className="flex flex-col">
              {PUBLIC_PRIMARY_LINKS.map((link, index) => {
                const active = isPublicNavActive(pathname, link.to);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    ref={index === 0 ? panelFirstLinkRef : undefined}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-11 items-center rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors ${focusRing} ${
                      active ? ACTIVE_LINK : IDLE_PANEL_LINK
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>

            <p className={PANEL_HEADING}>Jelajahi</p>
            <div className="flex flex-col">
              {PUBLIC_SECONDARY_LINKS.map((link) => {
                const active = isPublicNavActive(pathname, link.to);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-11 items-center rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors ${focusRing} ${
                      active ? ACTIVE_LINK : IDLE_PANEL_LINK
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>

            {hasSectionLinks && (
              <>
                <p className={PANEL_HEADING}>Di halaman ini</p>
                <div className="flex flex-col">
                  {sectionLinks.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex min-h-11 items-center rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors ${focusRing} ${IDLE_PANEL_LINK}`}
                    >
                      {link.label}
                    </a>
                  ))}
                </div>
              </>
            )}

            {showCta && (
              <div className="px-1 pt-2">
                <Link
                  to={PUBLIC_CTA.to}
                  onClick={() => setMobileOpen(false)}
                  className={`ui-btn-primary ${focusRing} flex min-h-11 items-center justify-center rounded-full px-4 text-[13px] font-semibold whitespace-nowrap`}
                >
                  {PUBLIC_CTA.label}
                </Link>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
