import { useState } from 'react';
import { Link } from 'react-router-dom';
import promotionPhoto from '../../assets/landing/festival-minang.jpg';
import { Button } from '../shadcn/button';
import { Card } from '../shadcn/card';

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
    <section id="sponsor" className="scroll-mt-28 border-b border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
        <div className="flex min-w-0 flex-col items-start gap-5">
          <p className="text-sm font-semibold text-[var(--wf-ink-muted)]">Peluang tambahan (opsional)</p>
          <h2 className="max-w-2xl text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
            Dukungan promosi sampai peluang Lead Sponsor
          </h2>
          <p className="max-w-[60ch] text-base leading-7 text-[var(--wf-ink-muted)]">
            Kami bisa bantu menghubungkan acaramu dengan mitra atau tenant yang sejalan untuk kolaborasi promosi maupun peluang Lead Sponsor.
          </p>
          <Button asChild className="h-auto! min-h-11 max-w-full whitespace-normal rounded-[var(--radius-control)] bg-[var(--wf-cta)]! px-5 py-3 text-sm font-bold text-[var(--wf-accent-ink)]! transition-colors hover:bg-[var(--wf-accent-hover)]! ui-focus-ring">
            <Link to="/sponsor">Lihat peluang Lead Sponsor</Link>
          </Button>
          <p className="max-w-[60ch] text-sm leading-6 text-[var(--wf-ink-muted)]">
            Dukungan sponsor berbentuk kolaborasi promosi atau koneksi mitra, bukan dana tunai dari mall. Ketersediaannya mengikuti hasil review.
          </p>
        </div>
        <div className="min-w-0">
          {metrics && (
            <div className="mb-5">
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
          <Card className="gap-0! overflow-hidden rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)]! p-0! shadow-none! ring-0!">
            <figure className="min-w-0">
              {hasPostImage ? (
                <img src={imageUrl} alt="Contoh materi acara yang dipublikasikan akun Instagram @metmalbekasi" width={1200} height={900} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailedImageUrl(imageUrl || null)} className="aspect-[4/3] w-full bg-[var(--wf-board-2)] object-contain" />
              ) : (
                <img src={promotionPhoto} alt="Pengunjung berfoto bersama figur promosi di depan gerai minuman" width={2200} height={1652} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
              )}
              <figcaption className="p-5 sm:p-6">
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
                <ul aria-label="Kanal dukungan promosi" className="mt-5 grid gap-3 border-t border-[var(--wf-rule)] pt-4 text-sm font-semibold text-[var(--wf-ink)] sm:grid-cols-3">
                  <li>Media sosial resmi</li>
                  <li>Layar informasi mall</li>
                  <li>Kolaborasi tenant</li>
                </ul>
                <p className="mt-3 text-xs leading-5 text-[var(--wf-ink-muted)]">Pilihan kanal dan penempatan materi mengikuti hasil review tim Marcomm.</p>
              </figcaption>
            </figure>
          </Card>
        </div>
      </div>
    </section>
  );
}
