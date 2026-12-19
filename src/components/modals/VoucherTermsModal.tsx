/**
 * Syarat & Ketentuan program Voucher Tenant (`docs/prd/features/draft-voucher-tenant.md`).
 *
 * Isi dipadatkan dari dokumen resmi untuk ditampilkan di halaman partisipasi
 * tenant (A-008). Array (bukan satu string panjang) supaya tiap poin bisa
 * dirender sebagai list dan mudah difilter saat dokumen sumber direvisi.
 * Bila dokumen resmi berubah, sinkronkan bagian ini.
 */
export const VOUCHER_TERMS_SECTIONS: { title: string; items: string[] }[] = [
  {
    title: 'A. Umum',
    items: [
      'Program ini hanya berlaku untuk event yang diselenggarakan di Metropolitan Mall Bekasi.',
      'Keikutsertaan tenant bersifat sukarela dan tidak dipungut biaya (kecuali disepakati lain secara tertulis).',
      'Voucher tidak dapat diuangkan, tidak dapat ditukar dengan uang tunai, dan tidak berlaku untuk pembelian produk tertentu yang dikecualikan oleh tenant (wajib dicantumkan saat pengajuan).',
      'Voucher hanya berlaku di tenant penerbit, di Metropolitan Mall Bekasi.',
    ],
  },
  {
    title: 'B. Kelayakan Tenant',
    items: [
      'Tenant harus berstatus aktif dan memiliki tenant operasional di Metropolitan Mall Bekasi.',
      'Tenant wajib menyelesaikan seluruh kewajiban administratif/penyewaan yang berlaku.',
      'Tenant yang memiliki tunggakan atau pelanggaran sewa dapat ditolak atau dicabut partisipasinya.',
      'Satu tenant dapat mengajukan lebih dari satu voucher untuk event berbeda, namun setiap voucher harus diajukan dan disetujui secara terpisah.',
    ],
  },
  {
    title: 'C. Masa Berlaku',
    items: [
      'Voucher dapat diberikan/diklaim sebelum event dimulai maupun saat event berlangsung, sesuai kebijakan tenant.',
      'Voucher berlaku sesuai ketentuan tertulis pada voucher (umumnya selama periode event berlangsung, kecuali dinyatakan lain).',
      'Perpanjangan masa berlaku dapat dilakukan atas persetujuan Marcomm.',
      'Voucher yang telah lewat masa berlaku otomatis tidak sah dan tidak dapat digunakan.',
    ],
  },
  {
    title: 'D. Ketentuan Pemakaian',
    items: [
      'Satu voucher berlaku untuk satu transaksi (kecuali dinyatakan lain oleh tenant).',
      'Tidak ada limit per pengunjung — pengunjung dapat menggunakan voucher sesuai kebijakan tenant (misal: berulang selama event, selama ketentuan voucher memungkinkan).',
      'Voucher tidak dapat digabung dengan promo/diskonto lain kecuali tenant menyatakan sebaliknya.',
      'Voucher hanya berlaku untuk pembelian reguler; tidak berlaku untuk pembelian voucher lain, uang muka, atau transaksi yang dikecualikan tenant.',
      'Pengunjung wajib menunjukkan voucher pada saat transaksi, sebelum pembayaran.',
      'Voucher yang sudah terpakai tidak dapat digunakan kembali.',
      'Jika terjadi penyalahgunaan atau indikasi pemalsuan, Marcomm dan tenant berhak menolak voucher tersebut.',
    ],
  },
  {
    title: 'E. Kewajiban Tenant',
    items: [
      'Tenant wajib melayani pemegang voucher sesuai ketentuan yang tercantum pada voucher.',
      'Tenant wajib mencantumkan ketentuan voucher secara tertulis dan jelas pada voucher itu sendiri, minimal: jenis promo, nilai/diskonto, minimum belanja (bila ada), produk yang dikecualikan, kapan voucher dapat diklaim/digunakan, masa berlaku, dan syarat lain yang relevan.',
      'Tenant tidak boleh mengubah ketentuan voucher secara sepihak setelah voucher dipublikasikan.',
      'Tenant bertanggung jawab penuh atas kualitas produk/layanan yang diberikan terkait voucher.',
    ],
  },
  {
    title: 'F. Hak Metropolitan Mall Bekasi',
    items: [
      'Marcomm berhak menyetujui, menunda, atau menolak setiap pengajuan voucher tanpa kewajiban memberikan alasan tertulis.',
      'Marcomm berhak mencabut atau membatalkan voucher yang sudah dipublikasikan bila ditemukan pelanggaran, kesalahan informasi, atau demi kepentingan operasional mall.',
      'Marcomm berhak mengubah, menambah, atau menghapus ketentuan program dengan pemberitahuan wajar.',
      'Keputusan Marcomm atas sengketa pemakaian voucher bersifat final.',
    ],
  },
  {
    title: 'G. Sanksi',
    items: [
      'Pelanggaran ketentuan dapat mengakibatkan penolakan pengajuan berikutnya, pencabutan voucher aktif, dan/atau sanksi lain sesuai ketentuan sewa yang berlaku.',
      'Pemalsuan atau penyalahgunaan voucher oleh pengunjung dapat dilaporkan kepada pihak berwenang.',
    ],
  },
  {
    title: 'H. Data & Privasi',
    items: [
      'Data pengajuan dan penggunaan voucher digunakan untuk keperluan operasional dan evaluasi program.',
      'Metmal Bekasi dan tenant tidak akan membagikan data pribadi pengunjung kepada pihak ketiga tanpa persetujuan, kecuali diwajibkan hukum.',
    ],
  },
  {
    title: 'I. Lain-lain',
    items: [
      'Program ini tidak mengubah hubungan hukum antara tenant dan pengunjung; transaksi tetap antara tenant dan pengunjung.',
      'Jika ada bagian dari syarat & ketentuan ini batal demi hukum, bagian lain tetap berlaku.',
      'Syarat & ketentuan ini dapat diperbarui sewaktu-waktu; versi terbaru akan dipublikasikan.',
    ],
  },
];

export default function VoucherTermsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-bold text-[var(--wf-ink)]">Syarat &amp; Ketentuan Voucher Tenant</h2>
      <p className="text-xs text-[var(--wf-ink-muted)]">
        Ringkasan resmi program voucher tenant. Dengan mengajukan voucher, tenant dianggap menyetujui ketentuan ini.
      </p>
      <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1 text-sm leading-relaxed text-[var(--wf-ink)]">
        {VOUCHER_TERMS_SECTIONS.map((section) => (
          <section key={section.title}>
            <h3 className="text-sm font-semibold text-[var(--wf-ink)]">{section.title}</h3>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-[13px] text-[var(--wf-ink-muted)]">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board)] px-4 py-2 text-sm font-semibold text-[var(--wf-ink)] transition-colors hover:bg-[var(--wf-board-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-tosca)]"
        >
          Tutup
        </button>
      </div>
    </div>
  );
}
