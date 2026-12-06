import { Link } from 'react-router-dom';
import mallLogo from '../../assets/brand/LOGOMETMAL2016-01.svg';
import { OFFICE_PHONE } from '../../constants/sop';
import { PUBLIC_CTA, PUBLIC_PRIMARY_LINKS, PUBLIC_SECONDARY_LINKS } from './publicNav';

export function PublicSiteFooter() {
  return (
    <>
      <section aria-labelledby="public-footer-cta-title" className="public-footer-cta px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl">
            <h2 id="public-footer-cta-title" className="text-balance text-2xl font-bold leading-tight text-white sm:text-3xl">Punya ide acara seru?</h2>
            <p className="mt-3 text-sm leading-7 text-[var(--text-on-deep)]">
              Yuk, wujudkan kegiatan komunitas, kampus, bisnis, atau instansi kamu di Metropolitan Mall Bekasi.
            </p>
          </div>
          <Link to={PUBLIC_CTA.to} className="ui-focus-ring inline-flex min-h-11 items-center rounded-full bg-white px-6 py-3 text-sm font-bold text-[var(--surface-deep)] transition hover:bg-white/90">
            {PUBLIC_CTA.label}
          </Link>
        </div>
      </section>
      <footer className="public-footer px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr]">
        <div>
          <Link to="/" className="inline-flex min-h-11 rounded-lg ui-focus-ring" aria-label="Beranda Metropolitan Mall Bekasi">
            <img src={mallLogo} alt="" className="h-auto w-[102px] rounded-lg bg-white p-2" />
          </Link>
          <p className="mt-5 text-sm leading-6">&copy; {new Date().getFullYear()} Metropolitan Mall Bekasi</p>
          <p className="mt-1 text-sm leading-6">Metland Coloring Life</p>
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-white">Hubungi tim kami</h2>
          <a href="tel:+62218855555;ext=214" className="mt-3 flex min-h-11 w-fit items-center rounded-sm text-sm hover:underline ui-focus-ring">{OFFICE_PHONE}</a>
          <a href="mailto:marketing@malmetropolitan.com" className="flex min-h-11 w-fit max-w-full items-center break-all rounded-sm text-sm hover:underline ui-focus-ring">marketing@malmetropolitan.com</a>
        </div>
        <nav aria-label="Navigasi footer" className="grid grid-cols-2 gap-x-6 gap-y-1 md:col-span-2 lg:col-span-1">
          {[...PUBLIC_PRIMARY_LINKS, ...PUBLIC_SECONDARY_LINKS].map(link => (
            <Link key={link.to} to={link.to} className="inline-flex min-h-11 items-center rounded-sm text-sm font-medium hover:underline ui-focus-ring">{link.label}</Link>
          ))}
        </nav>
      </div>
    </footer>
    </>
  );
}
