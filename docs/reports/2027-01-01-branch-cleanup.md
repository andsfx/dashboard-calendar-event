# Pembersihan branch merged — 1 Januari 2027

T-B3 Audit 009 memangkas enam branch lokal dan empat branch remote yang seluruh commit-nya sudah tercakup di `main` (`6c997f0dae6e275892873effc2195f9f51f3d901`). Tidak ada commit unik pada kandidat, worktree yang memakai kandidat, atau PR terbuka dengan kandidat sebagai sumber.

## Ref yang dipangkas

| Branch | Tip sebelum pemangkasan | Lokal | Remote |
|---|---|---|---|
| `autoresearch/session-20260903` | `15ff0d798aab8e4281aee0c77cfdff5d5eda5c23` | Ya | Ya |
| `fix/community-landing-p0` | `0a0a9a578c22292432ab2bea15b6fe17fc118bb7` | Ya | Ya |
| `fix/tenant-survey-event-list` | `77c17c0cd32cbdfe1abcebcc3dd11c9603129c38` | Ya | Tidak ada |
| `fix/tenant-survey-uiux` | `e29acb7017ecc2cc839083e123b12c8738996d6f` | Ya | Tidak ada |
| `preview/landing-audit-20261203` | `c3d06b3c8bc709d4d85c19174c870dfc0afdb346` | Ya | Ya |
| `worktree-security-p0` | `34b3eb8f0d898dc2e58eb4c52170fb64d3576b3d` | Ya | Ya |

## Verifikasi dan pemulihan

Pemeriksaan mencakup ancestry terhadap `main`, tip remote live, worktree, branch default/protected, dan sumber PR terbuka. Tip diverifikasi lagi tepat sebelum penghapusan. Penghapusan remote memakai transaksi atomik dan lease per tip: perubahan tip oleh orang lain akan membatalkan transaksi. Penghapusan lokal memakai `git branch -d`.

Snapshot ref dan manifest lengkap disimpan lokal di `.deploy/tb3-refs-before.json`, `.deploy/tb3-pruned-branches.json`, dan `.deploy/tb3-refs-after.txt`. Tabel di atas juga menyimpan SHA penuh untuk pemulihan tanpa bergantung pada artefak lokal. Semua commit tetap reachable dari `main`.

```sh
# Ganti <nama> dan <sha> dengan pasangan pada tabel.
git branch <nama> <sha>
# Jalankan hanya bila branch remote memang perlu dipulihkan.
git push origin <sha>:refs/heads/<nama>
```

## Ref yang dipertahankan

- `main`, `development`, dan remote `master` tetap ada; peran branch tetap/legacy tidak diakhiri lewat batch ini.
- Empat branch lokal belum merged tetap ada: `backup/gitignore-noise` (dua commit unik), `backup/unwanted-main-commits` (tiga), `backup/wip-community-landing` (satu), `chore/security-p1` (tiga). Branch terakhir dipakai worktree security.
- Delapan branch remote belum merged tetap ada, termasuk `release/kesiapan-rilis`, `swarm/*`, dan sumber PR terbuka #46, #1, serta #3.
- Worktree yang ada dipertahankan.

Hasil akhir: enam branch lokal, sebelas remote-tracking branch, dan symbolic `origin/HEAD` — **18 ref**, dari inventaris awal 28 ref.
