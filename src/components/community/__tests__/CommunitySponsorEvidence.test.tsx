import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CommunitySponsor, type PromotionPost } from '../CommunitySponsor';

const officialPost: PromotionPost = {
  ownerUsername: 'metmalbekasi',
  postUrl: 'https://www.instagram.com/p/VerifiedExample/',
  cachedImageUrl: 'https://example.com/official-promotion.jpg',
  caption: 'Jadwal kegiatan komunitas di Metropolitan Mall Bekasi.',
  postTimestamp: '2026-10-09T11:52:46.000Z',
  syncedAt: '2026-10-18T09:08:37.014Z',
  likesCount: 38,
  commentsCount: 4,
};

function renderSponsor(props: Parameters<typeof CommunitySponsor>[0] = {}) {
  return render(<MemoryRouter><CommunitySponsor {...props} /></MemoryRouter>);
}

describe('bukti publikasi sponsor', () => {
  it('menautkan gambar dan interaksi ke unggahan akun resmi yang sama, disertai tanggal pencatatan', () => {
    renderSponsor({ posts: [{ ...officialPost, ownerUsername: 'other_account', likesCount: 999 }, officialPost] });
    expect(screen.getByRole('img')).toHaveAttribute('src', officialPost.cachedImageUrl);
    expect(screen.getByRole('link', { name: 'Lihat publikasi asli di Instagram' })).toHaveAttribute('href', officialPost.postUrl);
    expect(screen.getByText('38')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.queryByText('999')).not.toBeInTheDocument();
    expect(screen.getByText(/dicatat 18 Oktober 2026/)).toHaveTextContent('Bukan angka jangkauan');
    expect(screen.getByText('9 Oktober 2026')).toHaveAttribute('dateTime', officialPost.postTimestamp);
  });

  it.each([
    { likesCount: -1 },
    { commentsCount: 1.5 },
    { syncedAt: undefined },
    { syncedAt: 'invalid-date' },
    { likesCount: undefined },
  ])('tidak menyajikan metrik yang tidak lengkap atau tidak valid: %j', override => {
    renderSponsor({ posts: [{ ...officialPost, ...override }] });
    expect(screen.queryByText('Suka pada unggahan')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lihat publikasi asli di Instagram' })).toBeInTheDocument();
  });

  it('mempertahankan angka nol yang benar-benar tersedia', () => {
    const { container } = renderSponsor({ posts: [{ ...officialPost, likesCount: 0, commentsCount: 0 }] });
    expect([...container.querySelectorAll('dd')].map(el => el.textContent)).toEqual(['0', '0']);
  });

  it.each(['https://instagram.com.evil.example/p/Bad/', 'javascript:alert(1)', 'https://www.instagram.com/other_account/'])('menolak tautan publikasi yang bukan sumber resmi: %s', postUrl => {
    renderSponsor({ posts: [{ ...officialPost, postUrl }] });
    expect(screen.queryByRole('link', { name: 'Lihat publikasi asli di Instagram' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lihat Instagram @metmalbekasi' })).toHaveAttribute('href', 'https://www.instagram.com/metmalbekasi/');
  });

  it('tetap menyediakan sumber asli bila gambar unggahan gagal dimuat', () => {
    renderSponsor({ posts: [officialPost] });
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByRole('status')).toHaveTextContent('Gambar unggahan belum bisa dimuat');
    expect(screen.getByRole('link', { name: 'Lihat publikasi asli di Instagram' })).toHaveAttribute('href', officialPost.postUrl);
    expect(screen.getByRole('img')).not.toHaveAttribute('src', officialPost.cachedImageUrl);
  });

  it.each([
    { props: { isLoading: true }, message: 'Memuat contoh publikasi' },
    { props: { hasError: true }, message: 'Contoh publikasi belum bisa dimuat' },
    { props: {}, message: 'Lihat contoh publikasi acara' },
  ])('menyediakan konteks dan jalur ke akun resmi ketika cache belum tersedia: $message', ({ props, message }) => {
    renderSponsor(props);
    expect(screen.getByRole('status')).toHaveTextContent(message);
    expect(screen.getByRole('link', { name: 'Lihat Instagram @metmalbekasi' })).toBeInTheDocument();
  });
});
