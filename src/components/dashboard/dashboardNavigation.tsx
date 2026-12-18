import {
  Activity,
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  FileEdit,
  FileText,
  Globe,
  Handshake,
  Images,
  LayoutDashboard,
  MapPin,
  Newspaper,
  Palette,
  Sparkles,
  Store,
  TrendingUp,
  UserCog,
  Users,
} from 'lucide-react';
import type { AnnualTheme, CommunityRegistration, DraftEventItem, ExhibitionLead, TenantEventProposal, TenantParticipation } from '../../types';
import type { Permissions } from '../../hooks/usePermission';

/** Monoline admin icons: stroke 1.5 matches brand-spec / HTML prototype (1.4) */
const NAV = 'h-4 w-4 shrink-0';
const CARD = 'h-5 w-5 shrink-0';
const sw = 1.5;

export interface DashboardNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  action: 'route' | 'callback';
  route?: string;
  callback?: () => void;
  /** Fitur sengaja ditutup sementara: rail menandainya agar tidak dikira rusak. */
  maintenance?: boolean;
}

export interface DashboardNavGroup {
  label: string;
  items: DashboardNavItem[];
}

interface DashboardNavCallbacks {
  onOpenInstagramSettings: () => void;
  onOpenAlbumManager: () => void;
  onOpenLetterPicker: () => void;
  onOpenNewsManager: () => void;
  onOpenSponsorManager: () => void;
  onOpenEventAreaManager: () => void;
}

/** Rute nyata per modul konten: bukan query param yang membuka modal. */
export const CONTENT_ROUTES = {
  'landing-page': '/dashboard/content/landing',
  'album-gallery': '/dashboard/content/galeri',
  'event-areas': '/dashboard/content/foto-area',
  letter: '/dashboard/content/surat',
  news: '/dashboard/content/berita',
  sponsorship: '/dashboard/content/sponsorship',
} as const satisfies Record<string, string>;

/** Canonical Dashboard Group labels, in display order, used by the register
 *  "Semua modul" to group its rows. The rail lists the same six groups, but
 *  with its own literal labels: this constant does not drive the rail. */
export type DashboardGroupLabel = 'Ringkasan' | 'Kelola event' | 'Interaksi' | 'Survei' | 'Sistem' | 'Konten';

export const DASHBOARD_GROUP_ORDER: DashboardGroupLabel[] = [
  'Ringkasan',
  'Kelola event',
  'Interaksi',
  'Survei',
  'Sistem',
  'Konten',
];

/**
 * Antrian yang benar-benar menunggu keputusan manusia. Kehadirannya, bukan
 * angkanya, yang menentukan berat sebuah modul di Pusat Komando: modul tanpa
 * antrian hanya baris direktori, modul ber-antrian naik ke register
 * "Perlu tindakan" dengan angka, keadaan, dan aksi.
 */
export interface CommandCenterQueue {
  count: number;
  /** Keadaan antrian dalam kata (mis. "menunggu tinjauan"). */
  state: string;
  /** Label aksi menuju modul yang memilikinya. */
  action: string;
  /** Pesan gagal muat: antrian yang tak terbaca tidak boleh terbaca kosong. */
  error?: string | null;
}

export interface CommandCenterCard {
  id: string;
  title: string;
  /** Satu baris: modul ini untuk apa. Kalimatnya sama dengan plat lokasi dan
   *  rail (lihat `WAYFINDING`), jadi satu modul tidak menyebut dirinya dengan
   *  dua kalimat berbeda. */
  subtitle: string;
  icon: React.ReactNode;
  route: string;
  /** Dashboard Group this module belongs to: the register's grouping key. */
  group: DashboardGroupLabel;
  /** Antrian manusia. Tidak ada angka di baris direktori: angkanya hidup di
   *  register "Perlu tindakan", sekali, supaya tidak diulang di satu halaman. */
  queue?: CommandCenterQueue;
  /** Keadaan bukan-antrian yang menyebut NAMA, bukan angka (mis. tema aktif). */
  state?: string;
  /** Fitur sengaja ditutup sementara: baris menandainya agar tidak dikira rusak. */
  maintenance?: boolean;
}

interface CommandCenterCardParams {
  activeDrafts: DraftEventItem[];
  annualThemes: AnnualTheme[];
  communityRegistrations: CommunityRegistration[];
  /** Pengajuan pameran/aktivasi yang menunggu review manusia. */
  exhibitionLeads?: ExhibitionLead[];
  /** Pengajuan kolaborasi tenant yang menunggu review manusia. */
  tenantProposals?: TenantEventProposal[];
  /** Pengajuan partisipasi tenant (open booth & voucher) yang menunggu review. */
  tenantParticipations?: TenantParticipation[];
  /** Pesan error saat fetch draft gagal: antrian tidak boleh dianggap kosong */
  draftsError?: string | null;
  /** Galat muat per sumber antrian: antrian yang gagal dimuat tidak boleh dianggap kosong. */
  queueErrors?: Partial<Record<'exhibitions' | 'tenantProposals' | 'tenantParticipations', string | null>>;
  permissions: Permissions;
}

export function getDashboardNavGroups(
  permissions: Permissions,
  callbacks: DashboardNavCallbacks,
): DashboardNavGroup[] {
  // TR-only accounts: analytics page only (no command center / event ops)
  const isTrOnly = permissions.isTenantRelation && !permissions.canEditEvents;

  return [
    {
      label: 'Ringkasan',
      items: [
        ...(!isTrOnly ? [{ id: 'overview', label: 'Pusat Komando', icon: <LayoutDashboard className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard' }] : []),
        ...(!isTrOnly && !permissions.isDemo && !permissions.isEoTenant ? [{ id: 'insights', label: 'Insight Cerdas', icon: <Sparkles className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/insights' }] : []),
        ...(permissions.canViewSurvey ? [{ id: 'analytics', label: 'Analitik', icon: <BarChart3 className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/analytics' }] : []),
      ],
    },
    {
      label: 'Kelola event',
      items: [
        ...(!isTrOnly ? [{ id: 'events', label: 'Jadwal event', icon: <CalendarDays className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/events' }] : []),
        ...(permissions.canViewDrafts ? [{ id: 'drafts', label: 'Antrian draft', icon: <FileEdit className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/drafts' }] : []),
        ...(permissions.canViewThemes ? [{ id: 'themes', label: 'Tema tahunan', icon: <Palette className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/themes' }] : []),
        ...(permissions.canViewExhibitions ? [{ id: 'exhibitions', label: 'Pameran dan aktivasi', icon: <Store className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/exhibitions' }] : []),
      ],
    },
    {
      label: 'Interaksi',
      items: [
        ...(permissions.canViewRegistrations ? [{ id: 'registrations', label: 'Pendaftaran', icon: <Users className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/registrations' }] : []),
        ...(permissions.canViewTenantProposals ? [{ id: 'tenant-proposals', label: 'Kolaborasi tenant', icon: <Handshake className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/tenant-proposals' }] : []),
        ...(permissions.canViewTenantParticipations ? [{ id: 'tenant-participations', label: 'Partisipasi tenant', icon: <Store className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/tenant-participations' }] : []),
      ],
    },
    {
      label: 'Survei',
      items: [
        ...(permissions.canViewSurvey ? [{ id: 'survey', label: 'Survei kepuasan', icon: <ClipboardCheck className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/survey' }] : []),
        ...(permissions.canViewTenantSurveys ? [{ id: 'tenant-surveys', label: 'Evaluasi tenant', icon: <Store className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/tenant-surveys' }] : []),
        ...(permissions.canViewTenantSurveyResults ? [{ id: 'tenant-survey-results', label: 'Hasil evaluasi tenant', icon: <TrendingUp className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/tenant-survey-results' }] : []),
      ],
    },
    {
      label: 'Sistem',
      items: [
        ...(permissions.canViewUsers ? [{ id: 'users', label: 'Manajemen pengguna', icon: <UserCog className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/users' }] : []),
        ...(permissions.canViewActivityLog ? [{ id: 'activity-log', label: 'Log aktivitas', icon: <Activity className={NAV} strokeWidth={sw} />, action: 'route' as const, route: '/dashboard/activity-log' }] : []),
      ],
    },
    {
      label: 'Konten',
      items: [
        ...(permissions.canViewSettings ? [
          { id: 'landing-page', label: 'Halaman Landing', icon: <Globe className={NAV} strokeWidth={sw} />, action: 'route' as const, route: CONTENT_ROUTES['landing-page'] },
          { id: 'album-gallery', label: 'Galeri Album', icon: <Images className={NAV} strokeWidth={sw} />, action: 'route' as const, route: CONTENT_ROUTES['album-gallery'] },
          { id: 'event-areas', label: 'Foto Area Event', icon: <MapPin className={NAV} strokeWidth={sw} />, action: 'route' as const, route: CONTENT_ROUTES['event-areas'] },
          { id: 'letter', label: 'Buat Surat', icon: <FileText className={NAV} strokeWidth={sw} />, action: 'route' as const, route: CONTENT_ROUTES['letter'] },
          { id: 'news', label: 'Berita', icon: <Newspaper className={NAV} strokeWidth={sw} />, action: 'route' as const, route: CONTENT_ROUTES['news'] },
        ] : []),
        ...(permissions.canViewSponsorship ? [
          { id: 'sponsorship', label: 'Sponsorship', icon: <Handshake className={NAV} strokeWidth={sw} />, action: 'route' as const, route: CONTENT_ROUTES['sponsorship'] },
        ] : []),
      ],
    },
  ].filter(group => group.items.length > 0);
}

export function getAllowedDashboardPaths(permissions: Permissions): string[] {
  const routeItems = getDashboardNavGroups(permissions, {
    onOpenInstagramSettings: () => undefined,
    onOpenAlbumManager: () => undefined,
    onOpenLetterPicker: () => undefined,
    onOpenNewsManager: () => undefined,
    onOpenSponsorManager: () => undefined,
    onOpenEventAreaManager: () => undefined,
  })
    .flatMap(group => group.items)
    .filter(item => item.action === 'route' && item.route)
    // Standalone routes (not under /dashboard/*) are not dashboard-path keys
    .filter(item => item.route === '/dashboard' || item.route?.startsWith('/dashboard/'))
    .map(item => item.route === '/dashboard' ? '/' : (item.route?.replace('/dashboard', '') || '/').split('?')[0] || '/');

  return Array.from(new Set(routeItems));
}

/**
 * Wayfinding map: what each admin route calls itself and what it is for.
 * Labels match the pylon entries; descriptions are the same sentences the
 * page bodies already used, so no new product claims are introduced.
 */
export interface WayfindingEntry {
  path: string;
  label: string;
  description: string;
}

const WAYFINDING: WayfindingEntry[] = [
  { path: '/', label: 'Pusat Komando', description: 'Keadaan hari ini dan antrian yang perlu tindakan' },
  { path: '/insights', label: 'Insight Cerdas', description: 'Analisis otomatis dan rekomendasi tindakan dari data event dan modul lain' },
  { path: '/events', label: 'Jadwal event', description: 'Kelola semua event dalam berbagai tampilan' },
  { path: '/drafts', label: 'Antrian draft', description: 'Kelola draft event sebelum dipublikasikan' },
  { path: '/themes', label: 'Tema tahunan', description: 'Kelola tema dan perencanaan tahunan' },
  { path: '/exhibitions', label: 'Pameran dan aktivasi', description: 'Kelola pameran Casual Leasing, tautan aktivasi, dan pengajuan brand atau EO' },
  { path: '/registrations', label: 'Pendaftaran', description: 'Kelola permintaan pendaftaran dari community' },
  { path: '/tenant-proposals', label: 'Kolaborasi tenant', description: 'Tinjau pengajuan event dan kerja sama dari tenant' },
  { path: '/tenant-participations', label: 'Partisipasi tenant', description: 'Tinjau pengajuan open booth dan voucher tenant per event' },
  { path: '/survey', label: 'Survei kepuasan', description: 'Kelola survei kepuasan pengunjung dan organizer per event' },
  { path: '/tenant-surveys', label: 'Evaluasi tenant', description: 'Self-assessment tenant per event' },
  { path: '/tenant-survey-results', label: 'Hasil evaluasi tenant', description: 'Hasil evaluasi tenant per event' },
  { path: '/analytics', label: 'Analitik', description: 'Analisis tren dan statistik event' },
  { path: '/users', label: 'Manajemen pengguna', description: 'Kelola pengguna dan hak akses' },
  { path: '/activity-log', label: 'Log aktivitas', description: 'Catatan semua aktivitas sistem' },
  { path: '/content/landing', label: 'Halaman Landing', description: 'Gambar hero dan feed Instagram halaman landing' },
  { path: '/content/galeri', label: 'Galeri Album', description: 'Album foto yang tampil di halaman galeri publik' },
  { path: '/content/foto-area', label: 'Foto Area Event', description: 'Area event dan foto representatifnya' },
  { path: '/content/surat', label: 'Buat Surat', description: 'Generator surat lokal: buka langsung, isi, terbitkan, bagikan' },
  { path: '/content/berita', label: 'Berita', description: 'Artikel berita yang tampil di situs publik' },
  { path: '/content/sponsorship', label: 'Sponsorship', description: 'Sponsor, status penawaran, dan kerja sama' },
];

const CONTENT_FALLBACK: WayfindingEntry = {
  path: '/content',
  label: 'Konten',
  description: 'Kelola konten publik: halaman landing, galeri, surat, berita, dan sponsorship',
};

/** Grup rail yang memuat sebuah rute, dipakai eyebrow kepala halaman. Group
 *  dipisahkan dari entri WAYFINDING karena beberapa modul berbagi grup dan
 *  dropdown Konten memakai fallback. */
const WAYFINDING_GROUPS: Record<string, DashboardGroupLabel> = {
  '/': 'Ringkasan',
  '/insights': 'Ringkasan',
  '/analytics': 'Ringkasan',
  '/events': 'Kelola event',
  '/drafts': 'Kelola event',
  '/themes': 'Kelola event',
  '/exhibitions': 'Kelola event',
  '/registrations': 'Interaksi',
  '/tenant-proposals': 'Interaksi',
  '/tenant-participations': 'Interaksi',
  '/survey': 'Survei',
  '/tenant-surveys': 'Survei',
  '/tenant-survey-results': 'Survei',
  '/users': 'Sistem',
  '/activity-log': 'Sistem',
};

export function getWayfindingGroup(dashboardPath: string): DashboardGroupLabel | null {
  if (dashboardPath.startsWith('/content')) return 'Konten';
  return WAYFINDING_GROUPS[dashboardPath === '' ? '/' : dashboardPath] ?? null;
}

/**
 * Resolve the current route to its location plate. Falls back to the first
 * entry (Pusat Komando) for unknown paths so the header never renders empty.
 */
export function getWayfindingMap(dashboardPath: string): { current: WayfindingEntry } {
  const normalized = dashboardPath === '' ? '/' : dashboardPath;
  const current = WAYFINDING.find(entry => entry.path === normalized)
    ?? (normalized.startsWith('/content') ? CONTENT_FALLBACK : undefined)
    ?? WAYFINDING[0];
  return { current: current as WayfindingEntry };
}

/** Absolute path for post-login / unauthorized redirect (may be outside /dashboard). */
export function getDefaultAppPath(permissions: Permissions): string {
  if (permissions.isTenantRelation) return '/tenant-survey-results';
  if (permissions.isEoTenant) return '/dashboard/tenant-surveys';
  const paths = getAllowedDashboardPaths(permissions);
  if (paths.includes('/')) return '/dashboard';
  const first = paths[0];
  return first ? `/dashboard${first}` : '/dashboard';
}

export function getDefaultDashboardPath(permissions: Permissions): string {
  if (permissions.isTenantRelation) return '/tenant-survey-results';
  if (permissions.isEoTenant) return '/tenant-surveys';
  const paths = getAllowedDashboardPaths(permissions);
  if (paths.includes('/')) return '/';
  return paths[0] || '/';
}

/** Kalimat "modul ini untuk apa", dibaca dari peta wayfinding yang sama dengan
 *  plat lokasi: satu modul, satu kalimat, tidak ada dua deskripsi paralel. */
const MODULE_PURPOSE: Record<string, string> = Object.fromEntries(
  WAYFINDING.map(entry => [entry.path, entry.description]),
);

/**
 * Isi register "Semua modul": modul yang boleh dibuka role ini, satu baris per
 * modul, dikelompokkan per Dashboard Group. Predicate izinnya identik dengan
 * rail (`canViewDrafts`, `canViewSettings`, `canViewSponsorship`, …) sehingga
 * modul yang tidak boleh dibuka tidak pernah muncul.
 *
 * Baris direktori sengaja TIDAK membawa angka. Angka antrian hidup sekali di
 * register "Perlu tindakan" (`CommandCenterSummary`); yang dibawa baris adalah
 * kalimat "modul ini untuk apa" plus penanda keadaan: titik penuh untuk modul
 * yang menunggu manusia (nama keadaannya dibawa `sr-only` + `title`, bentuknya
 * ikut membedakan tanpa warna), dan kalimat "Sedang diperbaiki" untuk modul
 * yang sengaja ditutup.
 */
export function getCommandCenterCards({
  activeDrafts,
  annualThemes,
  communityRegistrations,
  exhibitionLeads = [],
  tenantProposals = [],
  tenantParticipations = [],
  draftsError,
  queueErrors = {},
  permissions,
}: CommandCenterCardParams): CommandCenterCard[] {
  const pendingRegistrations = communityRegistrations.filter(r => r.status === 'pending').length;
  const pendingLeads = exhibitionLeads.filter(l => l.status === 'submitted').length;
  const pendingTenantProposals = tenantProposals.filter(p => p.status === 'pending').length;
  const pendingTenantParticipations = tenantParticipations.filter(p => p.status === 'pending').length;
  const isTrOnly = permissions.isTenantRelation && !permissions.canEditEvents;
  const currentTheme = annualThemes.find(theme => {
    const now = new Date();
    const start = new Date(theme.dateStart);
    const end = new Date(theme.dateEnd);
    return now >= start && now <= end;
  });

  /* Antrian draft: gagal muat ≠ kosong. Keduanya jadi `queue` supaya modulnya
     tetap naik ke "Perlu tindakan"; yang membedakan hanya keadaannya. */
  const draftQueue: CommandCenterQueue | undefined = draftsError
    ? { count: 0, state: 'Gagal dimuat', action: 'Buka antrian draft', error: draftsError }
    : activeDrafts.length > 0
      ? { count: activeDrafts.length, state: 'menunggu penerbitan', action: 'Buka antrian draft' }
      : undefined;

  const cards: CommandCenterCard[] = [
    {
      id: 'events',
      title: 'Jadwal event',
      subtitle: MODULE_PURPOSE['/events'] ?? 'Kelola semua event dalam berbagai tampilan',
      icon: <CalendarDays className={CARD} strokeWidth={sw} />,
      route: '/dashboard/events',
      group: 'Kelola event',
    },
    ...(permissions.canViewDrafts ? [{
      id: 'drafts',
      title: 'Antrian draft',
      subtitle: MODULE_PURPOSE['/drafts'] ?? 'Kelola draft event sebelum dipublikasikan',
      icon: <FileEdit className={CARD} strokeWidth={sw} />,
      route: '/dashboard/drafts',
      queue: draftQueue,
      group: 'Kelola event' as const,
    }] : []),
    ...(permissions.canViewThemes ? [{
      id: 'themes',
      title: 'Tema tahunan',
      subtitle: MODULE_PURPOSE['/themes'] ?? 'Kelola tema dan perencanaan tahunan',
      icon: <Palette className={CARD} strokeWidth={sw} />,
      route: '/dashboard/themes',
      state: currentTheme ? `Aktif: ${currentTheme.name}` : 'Belum ada tema aktif',
      group: 'Kelola event' as const,
    }] : []),
    ...(permissions.canViewExhibitions ? [{
      id: 'exhibitions',
      title: 'Pameran dan aktivasi',
      subtitle: MODULE_PURPOSE['/exhibitions'] ?? 'Kelola pameran, aktivasi, dan pengajuan brand atau EO',
      icon: <Store className={CARD} strokeWidth={sw} />,
      route: '/dashboard/exhibitions',
      queue: queueErrors.exhibitions
        ? { count: 0, state: 'Gagal dimuat', action: 'Buka pameran dan aktivasi', error: queueErrors.exhibitions }
        : pendingLeads > 0
        ? { count: pendingLeads, state: 'pengajuan menunggu tinjauan', action: 'Buka pameran dan aktivasi' }
        : undefined,
      group: 'Kelola event' as const,
    }] : []),
    ...(permissions.canViewRegistrations ? [{
      id: 'registrations',
      title: 'Pendaftaran',
      subtitle: MODULE_PURPOSE['/registrations'] ?? 'Kelola permintaan pendaftaran dari community',
      icon: <Users className={CARD} strokeWidth={sw} />,
      route: '/dashboard/registrations',
      queue: pendingRegistrations > 0
        ? { count: pendingRegistrations, state: 'menunggu tinjauan', action: 'Buka pendaftaran' }
        : undefined,
      group: 'Interaksi' as const,
    }] : []),
    ...(permissions.canViewTenantProposals ? [{
      id: 'tenant-proposals',
      title: 'Kolaborasi tenant',
      subtitle: MODULE_PURPOSE['/tenant-proposals'] ?? 'Tinjau pengajuan event dan kerja sama dari tenant',
      icon: <Handshake className={CARD} strokeWidth={sw} />,
      route: '/dashboard/tenant-proposals',
      queue: queueErrors.tenantProposals
        ? { count: 0, state: 'Gagal dimuat', action: 'Buka kolaborasi tenant', error: queueErrors.tenantProposals }
        : pendingTenantProposals > 0
        ? { count: pendingTenantProposals, state: 'pengajuan menunggu tinjauan', action: 'Buka kolaborasi tenant' }
        : undefined,
      group: 'Interaksi' as const,
    }] : []),
    ...(permissions.canViewTenantParticipations ? [{
      id: 'tenant-participations',
      title: 'Partisipasi tenant',
      subtitle: MODULE_PURPOSE['/tenant-participations'] ?? 'Tinjau pengajuan open booth dan voucher tenant per event',
      icon: <Store className={CARD} strokeWidth={sw} />,
      route: '/dashboard/tenant-participations',
      queue: queueErrors.tenantParticipations
        ? { count: 0, state: 'Gagal dimuat', action: 'Buka partisipasi tenant', error: queueErrors.tenantParticipations }
        : pendingTenantParticipations > 0
        ? { count: pendingTenantParticipations, state: 'pengajuan menunggu tinjauan', action: 'Buka partisipasi tenant' }
        : undefined,
      group: 'Interaksi' as const,
    }] : []),
    ...(permissions.canViewSurvey ? [{
      id: 'survey',
      title: 'Survei kepuasan',
      subtitle: MODULE_PURPOSE['/survey'] ?? 'Kelola survei kepuasan pengunjung dan organizer per event',
      icon: <ClipboardCheck className={CARD} strokeWidth={sw} />,
      route: '/dashboard/survey',
      group: 'Survei' as const,
    }] : []),
    ...(permissions.canViewTenantSurveys ? [{
      id: 'tenant-surveys',
      title: 'Evaluasi tenant',
      subtitle: MODULE_PURPOSE['/tenant-surveys'] ?? 'Self-assessment tenant per event',
      icon: <Store className={CARD} strokeWidth={sw} />,
      route: '/dashboard/tenant-surveys',
      group: 'Survei' as const,
    }] : []),
    ...(permissions.canViewTenantSurveyResults ? [{
      id: 'tenant-survey-results',
      title: 'Hasil evaluasi tenant',
      subtitle: 'Hasil evaluasi tenant',
      icon: <TrendingUp className={CARD} strokeWidth={sw} />,
      route: '/tenant-survey-results',
      group: 'Survei' as const,
    }] : []),
    ...(permissions.canViewSurvey ? [{
      id: 'analytics',
      title: 'Analitik',
      subtitle: MODULE_PURPOSE['/analytics'] ?? 'Analisis tren dan statistik event',
      icon: <BarChart3 className={CARD} strokeWidth={sw} />,
      route: '/dashboard/analytics',
      group: 'Ringkasan' as const,
    }] : []),
    ...(!isTrOnly && !permissions.isDemo && !permissions.isEoTenant ? [{
      id: 'insights',
      title: 'Insight Cerdas',
      subtitle: MODULE_PURPOSE['/insights'] ?? 'Analisis otomatis dan rekomendasi tindakan',
      icon: <Sparkles className={CARD} strokeWidth={sw} />,
      route: '/dashboard/insights',
      group: 'Ringkasan' as const,
    }] : []),
    ...(permissions.canViewActivityLog ? [{
      id: 'activity-log',
      title: 'Log aktivitas',
      subtitle: MODULE_PURPOSE['/activity-log'] ?? 'Catatan semua aktivitas sistem',
      icon: <Activity className={CARD} strokeWidth={sw} />,
      route: '/dashboard/activity-log',
      group: 'Sistem' as const,
    }] : []),
    ...(permissions.canViewUsers ? [{
      id: 'users',
      title: 'Manajemen pengguna',
      subtitle: MODULE_PURPOSE['/users'] ?? 'Kelola pengguna dan hak akses',
      icon: <UserCog className={CARD} strokeWidth={sw} />,
      route: '/dashboard/users',
      group: 'Sistem' as const,
    }] : []),
    /* Modul Konten: gate izin identik dengan rail (canViewSettings /
       canViewSponsorship), jadi baris ini tidak pernah bocor ke role yang
       tidak berhak. */
    ...(permissions.canViewSettings ? [
      {
        id: 'content-landing',
        title: 'Halaman Landing',
        subtitle: MODULE_PURPOSE[CONTENT_ROUTES['landing-page']] ?? 'Gambar hero dan feed Instagram halaman landing',
        icon: <Globe className={CARD} strokeWidth={sw} />,
        route: CONTENT_ROUTES['landing-page'],
        group: 'Konten' as const,
      },
      {
        id: 'content-galeri',
        title: 'Galeri Album',
        subtitle: MODULE_PURPOSE[CONTENT_ROUTES['album-gallery']] ?? 'Album foto yang tampil di halaman galeri publik',
        icon: <Images className={CARD} strokeWidth={sw} />,
        route: CONTENT_ROUTES['album-gallery'],
        group: 'Konten' as const,
      },
      {
        id: 'content-foto-area',
        title: 'Foto Area Event',
        subtitle: MODULE_PURPOSE[CONTENT_ROUTES['event-areas']] ?? 'Area event dan foto representatifnya',
        icon: <MapPin className={CARD} strokeWidth={sw} />,
        route: CONTENT_ROUTES['event-areas'],
        group: 'Konten' as const,
      },
      {
        id: 'content-surat',
        title: 'Buat Surat',
        subtitle: MODULE_PURPOSE[CONTENT_ROUTES.letter] ?? 'Generator surat lokal: buka langsung, isi, terbitkan, bagikan',
        icon: <FileText className={CARD} strokeWidth={sw} />,
        route: CONTENT_ROUTES.letter,
        group: 'Konten' as const,
      },
      {
        id: 'content-berita',
        title: 'Berita',
        subtitle: MODULE_PURPOSE[CONTENT_ROUTES.news] ?? 'Artikel berita yang tampil di situs publik',
        icon: <Newspaper className={CARD} strokeWidth={sw} />,
        route: CONTENT_ROUTES.news,
        group: 'Konten' as const,
      },
    ] : []),
    ...(permissions.canViewSponsorship ? [{
      id: 'content-sponsorship',
      title: 'Sponsorship',
      subtitle: MODULE_PURPOSE[CONTENT_ROUTES.sponsorship] ?? 'Sponsor, status penawaran, dan kerja sama',
      icon: <Handshake className={CARD} strokeWidth={sw} />,
      route: CONTENT_ROUTES.sponsorship,
      group: 'Konten' as const,
    }] : []),
  ];

  return cards;
}
