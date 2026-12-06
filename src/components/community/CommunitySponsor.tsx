import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Handshake, Monitor } from 'lucide-react';
import promotionPhoto from '../../assets/landing/festival-minang.jpg';
import { Button } from '../shadcn/button';
import { Card } from '../shadcn/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../shadcn/collapsible';

export interface PromotionPost {
  shortCode?: string;
  postUrl?: string;
  imageUrl?: string;
  cachedImageUrl?: string;
  caption?: string;
  ownerUsername?: string;
  postTimestamp?: string | null;
  syncedAt?: string;
  likesCount?: number;
  commentsCount?: number;
}

interface Props {
  posts?: PromotionPost[];
  isLoading?: boolean;
  hasError?: boolean;
}

const OFFICIAL_INSTAGRAM = 'https://www.instagram.com/metmalbekasi/';
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' });

function formatPostDate(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : dateFormat.format(date);
}

function isOfficialPost(post: PromotionPost): boolean {
  if (post.ownerUsername?.toLowerCase() !== 'metmalbekasi' || !post.postUrl) return false;
  try {
    const url = new URL(post.postUrl);
    return url.protocol === 'https:'
      && ['instagram.com', 'www.instagram.com'].includes(url.hostname)
      && /^\/(?:p|reel)\/[A-Za-z0-9_-]+\/?$/.test(url.pathname);
  } catch {
    return false;
  }
}

export function CommunitySponsor({ posts = [], isLoading = false, hasError = false }: Props) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const post = posts.find(isOfficialPost);
  const imageUrl = post?.cachedImageUrl || post?.imageUrl;
  const hasPostImage = Boolean(imageUrl && imageUrl !== failedImageUrl);
  const publishedDate = formatPostDate(post?.postTimestamp);
  const recordedDate = formatPostDate(post?.syncedAt);
  const likes = post?.likesCount;
  const comments = post?.commentsCount;
  const metrics = recordedDate && typeof likes === 'number' && Number.isInteger(likes) && likes >= 0
    && typeof comments === 'number' && Number.isInteger(comments) && comments >= 0
    ? { likes, comments } : null;
  return (
    <section id="sponsor" className="scroll-mt-28 border-b border-[var(--border-subtle)] bg-[var(--surface-tint)] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-[var(--wf-ink-muted)]">Peluang tambahan (opsional)</p>
          <h2 className="mt-4 text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
            Dukungan promosi sampai peluang Lead Sponsor
          </h2>
        </div>
        <ul aria-label="Kanal dukungan promosi" className="mt-10 grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
          <li className="min-w-0">
            <Card className="gap-0! overflow-hidden rounded-2xl border border-[var(--border-subtle)]! bg-[var(--surface-card)]! p-0! shadow-[var(--wf-shadow)] ring-0!">
              <Collapsible defaultOpen>
                <h3>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" className="group h-auto! min-h-14 w-full justify-between rounded-none px-5 py-4 text-left text-sm font-semibold whitespace-normal text-[var(--wf-ink)] ui-focus-ring">
                      Media sosial resmi
                      <ChevronDown className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
                    </Button>
                  </CollapsibleTrigger>
                </h3>
                <CollapsibleContent>
                  {metrics && (
                    <div className="px-5 pb-5">
                      <dl className="grid grid-cols-2 gap-4 border-y border-[var(--wf-rule)] py-4">
                        <div>
                          <dt className="text-sm text-[var(--wf-ink-muted)]">Suka pada unggahan</dt>
                          <dd className="mt-1 text-3xl font-bold tabular-nums text-[var(--wf-ink)]">{metrics.likes.toLocaleString('id-ID')}</dd>
                        </div>
                        <div>
                          <dt className="text-sm text-[var(--wf-ink-muted)]">Komentar pada unggahan</dt>
                          <dd className="mt-1 text-3xl font-bold tabular-nums text-[var(--wf-ink)]">{metrics.comments.toLocaleString('id-ID')}</dd>
                        </div>
                      </dl>
                      <p className="mt-2 text-xs leading-5 text-[var(--wf-ink-muted)]">Interaksi pada contoh di bawah, dicatat {recordedDate}. Bukan angka jangkauan atau proyeksi hasil acaramu.</p>
                    </div>
                  )}
                  <figure className="grid min-w-0 grid-cols-[6rem_minmax(0,1fr)] items-start gap-4 px-5 pb-5 sm:grid-cols-[8rem_minmax(0,1fr)] lg:grid-cols-[5.5rem_minmax(0,1fr)]">
                    {hasPostImage ? (
                      <img src={imageUrl} alt="Contoh materi acara yang dipublikasikan akun Instagram @metmalbekasi" width={1200} height={900} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailedImageUrl(imageUrl || null)} className="aspect-[4/5] w-full bg-[var(--wf-board-2)] object-contain" />
                    ) : (
                      <img src={promotionPhoto} alt="Pengunjung berfoto bersama figur promosi di depan gerai minuman" width={2200} height={1652} loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover" />
                    )}
                    <figcaption className="min-w-0 [overflow-wrap:anywhere]">
                      <p className="text-base font-semibold text-[var(--wf-ink)]">{hasPostImage ? 'Contoh publikasi di akun resmi' : 'Aktivitas pengunjung di area tenant'}</p>
                      {post ? (
                        <>
                          {post.caption && <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm leading-6 text-[var(--wf-ink-muted)]">{post.caption}</p>}
                          <p className="mt-3 text-sm leading-6 text-[var(--wf-ink-muted)]">
                            @metmalbekasi{publishedDate && <> · Terbit <time dateTime={post.postTimestamp || undefined}>{publishedDate}</time></>}
                          </p>
                          {!hasPostImage && <p role="status" className="mt-2 text-sm leading-6 text-[var(--wf-ink-muted)]">Gambar unggahan belum bisa dimuat. Buka publikasi aslinya untuk melihat materi promosi.</p>}
                          <a href={post.postUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-[var(--wf-accent)] hover:underline ui-focus-ring">Lihat publikasi asli di Instagram</a>
                        </>
                      ) : (
                        <>
                          <p role="status" className="mt-2 text-sm leading-6 text-[var(--wf-ink-muted)]">
                            {isLoading ? 'Memuat contoh publikasi dari akun resmi…' : hasError ? 'Contoh publikasi belum bisa dimuat. Kamu tetap bisa melihatnya di akun resmi.' : 'Lihat contoh publikasi acara di akun Instagram resmi Metropolitan Mall Bekasi.'}
                          </p>
                          <a href={OFFICIAL_INSTAGRAM} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-[var(--wf-accent)] hover:underline ui-focus-ring">Lihat Instagram @metmalbekasi</a>
                        </>
                      )}
                    </figcaption>
                  </figure>
                </CollapsibleContent>
              </Collapsible>
            </Card>
          </li>
          <li className="min-w-0">
            <Card className="gap-0! rounded-2xl border border-[var(--border-subtle)]! bg-[var(--surface-card)]! p-5! shadow-[var(--wf-shadow)] ring-0!">
              <Monitor className="size-8 text-[var(--wf-accent)]" aria-hidden="true" />
              <Collapsible className="mt-4">
                <h3>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" className="group h-auto! min-h-11 w-full justify-between rounded-md px-0 py-2 text-left text-sm font-semibold whitespace-normal text-[var(--wf-ink)] hover:bg-transparent ui-focus-ring">
                      Layar informasi mall
                      <ChevronDown className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
                    </Button>
                  </CollapsibleTrigger>
                </h3>
                <p className="mt-2 text-base leading-7 text-[var(--wf-ink-muted)]">Materi promosi dari acaramu kami bantu tayangkan di media sosial, layar informasi mall, dan kanal resmi Metmal Bekasi.</p>
                <CollapsibleContent>
                  <p className="mt-3 text-xs leading-5 text-[var(--wf-ink-muted)]">Pilihan kanal dan penempatan materi mengikuti hasil review tim Marcomm.</p>
                </CollapsibleContent>
              </Collapsible>
            </Card>
          </li>
          <li className="min-w-0">
            <Card className="gap-0! rounded-2xl border border-[var(--border-subtle)]! bg-[var(--surface-card)]! p-5! shadow-[var(--wf-shadow)] ring-0!">
              <Handshake className="size-8 text-[var(--wf-accent)]" aria-hidden="true" />
              <Collapsible defaultOpen className="mt-4">
                <h3>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" className="group h-auto! min-h-11 w-full justify-between rounded-md px-0 py-2 text-left text-sm font-semibold whitespace-normal text-[var(--wf-ink)] hover:bg-transparent ui-focus-ring">
                      Kolaborasi tenant
                      <ChevronDown className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
                    </Button>
                  </CollapsibleTrigger>
                </h3>
                <p className="mt-2 text-base leading-7 text-[var(--wf-ink-muted)]">
                  Kami bisa bantu menghubungkan acaramu dengan mitra atau tenant yang sejalan untuk kolaborasi promosi maupun peluang Lead Sponsor.
                </p>
                <CollapsibleContent>
                  <p className="mt-3 text-sm leading-6 text-[var(--wf-ink-muted)]">
                    Dukungan sponsor berbentuk kolaborasi promosi atau koneksi mitra, bukan dana tunai dari mall. Ketersediaannya mengikuti hasil review.
                  </p>
                </CollapsibleContent>
              </Collapsible>
              <Button asChild className="mt-5 h-auto! min-h-11 max-w-full whitespace-normal rounded-[var(--radius-control)] bg-[var(--wf-cta)]! px-5 py-3 text-sm font-bold text-[var(--wf-accent-ink)]! transition-colors hover:bg-[var(--wf-accent-hover)]! ui-focus-ring">
                <Link to="/daftar?dukungan=sponsor_connection">Ajukan kebutuhan dukungan</Link>
              </Button>
              <Link to="/sponsor" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--wf-accent)] hover:underline ui-focus-ring">
                Untuk brand yang ingin mendukung acara: Lihat peluang Lead Sponsor
              </Link>
            </Card>
          </li>
        </ul>
      </div>
    </section>
  );
}
