import { Mail, Phone } from 'lucide-react';
import { RevealSection } from './CommunityRevealPrimitives';

const focusRing = 'ui-focus-ring';

const CONTACTS = [
  {
    href: 'https://wa.me/6281318534823',
    title: 'WhatsApp Andy',
    detail: '0813-1853-4823',
    external: true,
    icon: Phone,
  },
  {
    href: 'https://wa.me/6281908142555',
    title: 'WhatsApp Uca',
    detail: '0819-0814-2555',
    external: true,
    icon: Phone,
  },
  {
    href: 'mailto:marketing@malmetropolitan.com',
    title: 'Email',
    detail: 'marketing@malmetropolitan.com',
    external: false,
    icon: Mail,
  },
] as const;

export function CommunityContact() {
  return (
    <RevealSection id="contact" className="scroll-mt-28 bg-brand-primary-950 px-4 py-[clamp(64px,7.5vw,112px)] text-white sm:px-6">
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-16">
        <div>
          <h2 className="max-w-[18ch] text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-[1.12] tracking-[-0.035em] text-white">
            Ada pertanyaan? Hubungi kami.
          </h2>
          <p className="mt-5 max-w-[52ch] text-base leading-7 text-white/80">
            Sampaikan pertanyaan seputar konsep, kebutuhan teknis, atau peluang kerja sama saat menghubungi tim melalui kanal resmi Metmal.
          </p>
        </div>

        <div className="border-t border-white/25 pt-7 lg:border-t-0 lg:border-l lg:border-white/25 lg:pt-0 lg:pl-10">
          <h3 className="text-xl font-semibold text-white">Metropolitan Mall Bekasi</h3>
          <ul className="mt-5 divide-y divide-white/15">
            <li className="py-4 first:pt-0">
              <a href="tel:+62218855555;ext=214" className={`inline-flex min-h-11 flex-col justify-center gap-1 rounded-sm text-white underline-offset-4 hover:text-brand-primary-100 hover:underline ${focusRing}`}>
                <span className="inline-flex items-center gap-2 text-sm font-semibold"><Phone className="h-4 w-4" aria-hidden="true" /> Telepon kantor</span>
                <span className="break-words text-sm leading-6 text-white/80">021-8855555 ext. 214</span>
              </a>
              <p className="mt-1 text-sm leading-6 text-white/70">Senin sampai Jumat, jam kerja</p>
            </li>
            {CONTACTS.map((contact) => {
              const Icon = contact.icon;
              return (
                <li key={contact.href} className="py-4 last:pb-0">
                  <a
                    href={contact.href}
                    {...(contact.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className={`inline-flex min-h-11 min-w-0 max-w-full flex-col justify-center gap-1 rounded-sm text-white underline-offset-4 hover:text-brand-primary-100 hover:underline ${focusRing}`}
                  >
                    <span className="inline-flex items-center gap-2 text-sm font-semibold"><Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{contact.title}</span>
                    <span className="break-words text-sm leading-6 text-white/80">{contact.detail}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </RevealSection>
  );
}
