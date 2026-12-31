/**
 * Auth — JWT (jose HS256) + cookie sb-access-token / sb-refresh-token.
 *
 * Pengganti api/_lib/auth.js (Supabase Auth) di VPS:
 *   - login : bcrypt compare users.password_hash → terbitkan JWT berpasangan,
 *             set cookie HttpOnly, update last_login_at, logActivity.
 *   - me    : verifikasi access; bila kedaluwarsa → refresh token diputar
 *             (akses baru + cookie refresh baru).
 *   - logout: hapus cookie.
 *
 * Payload JWT: { sub: user.id, role, email, display_name, typ: 'access'|'refresh' }
 *
 * Role guard default admin/superadmin; matriks tenant-survey dipertahankan:
 *   STAFF_ROLES         superadmin, admin
 *   ANALYTICS_READ_ROLES  + tenant_relation
 *   LIST_READ_ROLES      + eo_tenant
 *
 * Env: JWT_SECRET (wajib utk login/me; tanpa ini endpoint auth menolak 503
 * bersih), COOKIE_DOMAIN (opsional), COOKIE_SECURE (default: produksi).
 */
import { randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { db } from './db.js';
import { clientIp } from './lib/rateLimit.js';

export const ACCESS_TOKEN_TTL = 60 * 60;          // 1 jam
const REFRESH_TOKEN_TTL = 60 * 60 * 24 * 30;      // 30 hari
const ACCESS_COOKIE = 'sb-access-token';
const REFRESH_COOKIE = 'sb-refresh-token';
/**
 * Grace window untuk refresh token yang baru diputar. SPA menembak beberapa
 * request paralel saat boot (polling + /auth/me), jadi dua refresh dengan jti
 * lama dalam jendela singkat ini normal. Reuse di luar jendela = indikasi
 * token dicuri → seluruh family sesi dicabut.
 */
const REFRESH_REUSE_GRACE_MS = 10_000;
function refreshGraceMs() {
  const n = Number(process.env.REFRESH_REUSE_GRACE_MS ?? REFRESH_REUSE_GRACE_MS);
  return Number.isFinite(n) && n >= 0 ? n : REFRESH_REUSE_GRACE_MS;
}

export const STAFF_ROLES = ['superadmin', 'admin'];
export const ANALYTICS_READ_ROLES = ['superadmin', 'admin', 'tenant_relation'];
export const LIST_READ_ROLES = ['superadmin', 'admin', 'tenant_relation', 'eo_tenant'];

/**
 * Role `demo` — akun peragaan: boleh MELIHAT seluruh permukaan dashboard
 * (termasuk yang biasanya staff-only), tapi TIDAK boleh mengubah apa pun.
 *
 * Ditegakkan di backend, bukan hanya menyembunyikan tombol di UI: setiap
 * aksi tulis ditolak 403 di sini, jadi request langsung ke API pun gagal.
 * Baca tetap dibuka lewat ACTION_READ_ALLOWLIST di routes/admin.js.
 */
export const DEMO_ROLE = 'demo';
/**
 * Role `viewer` — baca-saja seperti demo, tapi HANYA pada permukaan yang memang
 * boleh dibaca viewer (docs/prd/SPEC.md §2: registrasi + survey kepuasan). Permukaan yang
 * SPEC tutup untuk viewer (activity log, manage users, export Evaluasi Tenant)
 * tetap memakai `DEMO_READ_ROLES`, jadi viewer tidak ikut masuk ke sana.
 */
export const VIEWER_ROLE = 'viewer';
export const DEMO_READ_ROLES = [...STAFF_ROLES, DEMO_ROLE];
export const ANALYTICS_READ_ROLES_WITH_DEMO = [...ANALYTICS_READ_ROLES, DEMO_ROLE];
export const LIST_READ_ROLES_WITH_DEMO = [...LIST_READ_ROLES, DEMO_ROLE];

/** Role yang boleh MELIHAT tapi tidak boleh mengubah (lihat READ_ONLY_ACTIONS). */
export const READ_ONLY_ROLES = [DEMO_ROLE, VIEWER_ROLE];

/**
 * Role yang boleh memanggil router aksi admin: staff + role baca-saja.
 *
 * Sebelumnya daftar ini hanya `DEMO_READ_ROLES`, sehingga `viewer` ditolak 403
 * di gate router padahal klien menampilkan halaman itu kepadanya
 * (`canViewTenantProposals`/`canViewRegistrations` = isViewer). Aksi tulis tetap
 * staff-only lewat `DEMO_READ_ACTIONS` / `VIEWER_READ_ACTIONS` di bawah.
 */
export const ADMIN_READ_ROLES = [...STAFF_ROLES, ...READ_ONLY_ROLES];

/**
 * Aksi admin yang AMAN dibaca role `demo`. Demo adalah akun peragaan yang
 * dibagikan: seluruh permukaan dashboard boleh dilihat (dengan PII disamarkan
 * di handler), KECUALI `getInsightNarrative` — aksi itu memanggil API AI
 * berbayar per panggilan dan menulis `activity_logs`, biaya/jejak yang tidak
 * boleh dipicu akun bersama. `viewer` tetap memilikinya (docs/prd/SPEC.md §2).
 *
 * Sengaja allowlist (bukan blocklist): aksi baru otomatis TERTUTUP untuk role
 * baca-saja. Lupa menambahkannya berarti mereka tidak bisa membacanya — bukan
 * berarti mereka bisa menulisnya.
 */
export const DEMO_READ_ACTIONS = new Set([
  'listEvents',
  'readDrafts',
  'readRegistrations',
  'listLetters',
  'listNewsArticles',
  'listSponsorLeads',
  'getLocationMapping',
  'listEventAreas',
  // `getInsightNarrative` SENGAJA tidak ada: `demo` adalah akun peragaan yang
  // dibagikan, sedangkan handler ini memanggil API AI berbayar per panggilan
  // DAN menulis baris `activity_logs`. Akun bersama tidak boleh membakar biaya
  // atau meninggalkan jejak tulis. `viewer` (staf read-only) tetap boleh,
  // sesuai docs/prd/SPEC.md §2.
  'listExhibitions',
  'listExhibitionLeads',
  'listExhibitionActivations',
  'listExhibitionSlots',
  'listTenantEventProposals',
  'listTenantParticipations',
  'listTenantParticipationOptions',
]);

/**
 * Aksi admin yang AMAN dibaca role `viewer`. Jauh lebih sempit dari demo:
 * docs/prd/SPEC.md §2 hanya memberi viewer "view" pada registrasi komunitas, kolaborasi
 * & partisipasi tenant, plus Insight Cerdas. Event, draft, surat, sponsor,
 * pameran, dan pemetaan lokasi tetap tertutup untuknya.
 *
 * `listNewsArticles` dan `listEventAreas` SENGAJA tidak ada: keduanya
 * permukaan admin, bukan publik — `listNewsArticles` mengembalikan SEMUA status
 * (termasuk draft yang belum terbit) dan `listEventAreas` menyertakan area
 * non-aktif. Viewer tidak punya `canViewSettings`/modul konten, jadi membaca
 * keduanya adalah over-read. Padanan publiknya (`GET /news`, `GET /areas`)
 * tetap tersedia tanpa login dan sudah tersaring.
 */
export const VIEWER_READ_ACTIONS = new Set([
  'readRegistrations',
  'listTenantEventProposals',
  'listTenantParticipations',
  'listTenantParticipationOptions',
  // docs/prd/SPEC.md §2 memberi viewer "Insight Cerdas" — dipertahankan. yang
  // dikecualikan hanya `demo` (lihat DEMO_READ_ACTIONS).
  'getInsightNarrative',
]);

/** Alias lama — perilaku identik dengan {@link DEMO_READ_ACTIONS}. */
export const READ_ONLY_ACTIONS = DEMO_READ_ACTIONS;

/**
 * Role staf yang secara default boleh menjalankan seluruh aksi admin
 * (superadmin & admin). Role lain wajib lewat allowlist eksplisit atau ditolak.
 */
const ADMIN_STAFF_SET = new Set(STAFF_ROLES);

/**
 * Boleh tidak role ini menjalankan aksi admin tersebut?
 *
 * Kontrak (dikunci di roleMatrix.test.js — ubah keduanya bersamaan):
 *   - `superadmin` / `admin` = ALLOW untuk semua aksi admin.
 *   - role baca-saja (`demo`/`viewer`) = ALLOWLIST ketat (`DEMO_READ_ACTIONS`
 *     dan `VIEWER_READ_ACTIONS`).
 *   - semua role lain (termasuk `eo_tenant`, `tenant_relation`, atau string tak
 *     dikenal) = DENY (fail-closed), sehingga memperluas `ADMIN_READ_ROLES`
 *     suatu saat tidak diam-diam memberi mereka akses tulis penuh.
 */
export function canPerformAdminAction(role, action) {
  if (ADMIN_STAFF_SET.has(role)) return true;
  if (role === DEMO_ROLE) return DEMO_READ_ACTIONS.has(action);
  if (role === VIEWER_ROLE) return VIEWER_READ_ACTIONS.has(action);
  return false;
}

/**
 * Role yang boleh MEMBACA hasil survey (termasuk demo — dengan masking PII).
 * `eo_tenant` ikut karena ia mengelola event yang ia selenggarakan.
 */
export const SURVEY_READ_ROLES = [...STAFF_ROLES, VIEWER_ROLE, 'eo_tenant', DEMO_ROLE];

/**
 * Role yang boleh MENGEKSPOR CSV survey — tanpa demo (PII mentah) dan tanpa
 * `eo_tenant`: EO hanya boleh melihat event yang ditugaskan kepadanya
 * (`assigned_events`), sedangkan CSV memuat SATU event per panggilan tanpa
 * batas baris — lebih aman ditutup daripada bergantung pada pemetaan event.
 */
export const SURVEY_EXPORT_ROLES = [...STAFF_ROLES, VIEWER_ROLE];

/**
 * Boleh tidak user ini membaca data survey event tersebut?
 *
 * `eo_tenant` HANYA event yang ada di `users.assigned_events`; role lain yang
 * lolos gate route (staff/viewer/demo) boleh semua event. Dipakai route survey
 * sebagai penentu akhir — menyembunyikan pilihan event di UI tidak cukup.
 *
 * @param {{role?: string, assigned_events?: unknown}|null|undefined} user
 * @param {string} eventId
 * @returns {boolean}
 */
export function canAccessSurveyEvent(user, eventId) {
  if (!eventId) return false;
  const role = user?.role;
  if (role === 'eo_tenant') {
    return Array.isArray(user.assigned_events) && user.assigned_events.includes(eventId);
  }
  return ['superadmin', 'admin', 'viewer', DEMO_ROLE].includes(role);
}

/**
 * Role yang boleh MENGEKSPOR CSV tenant (`GET /tenant/export`) — staff saja.
 * Demo ditutup (PII mentah), dan tenant_relation memakai alur PDF di klien,
 * bukan endpoint CSV mentah ini.
 */
export const TENANT_EXPORT_ROLES = [...STAFF_ROLES];

const WEAK_JWT_SECRETS = new Set(['change_me', 'changeme', 'secret', 'jwt_secret']);
let warnedWeakJwtSecret = false;

function secretKey() {
  const secret = process.env.JWT_SECRET || '';
  if (!secret) return null;
  const isWeak = secret.length < 32 || WEAK_JWT_SECRETS.has(secret.trim().toLowerCase());
  if (isWeak) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[auth] JWT_SECRET terlalu pendek (< 32 karakter) atau memakai placeholder! Menolak verifikasi/penandatanganan di produksi.');
      return null;
    }
    if (!warnedWeakJwtSecret && process.env.NODE_ENV !== 'test') {
      warnedWeakJwtSecret = true;
      console.warn('[auth] Peringatan: JWT_SECRET kurang dari 32 karakter atau memakai placeholder — wajib diganti di produksi.');
    }
  }
  return new TextEncoder().encode(secret);
}

/**
 * SameSite cookie ternormalisasi. Nilai tak dikenal JATUH ke 'lax' (fallback
 * aman) — jangan pernah diteruskan mentah ke res.cookie.
 *
 * Mengapa produksi memakai 'none': SPA di Vercel (`www.metmalcommunityspace…`)
 * dan API di VPS (`metmal.metmalcommunityspace…`) adalah DUA SITE berbeda.
 * 'lax' tidak mengirim cookie pada fetch/XHR lintas situs, sehingga login
 * tampak berhasil tetapi setiap request berikutnya 401. 'none' WAJIB
 * berpasangan dengan `Secure` (browser membuang SameSite=None tanpa Secure);
 * `cookieBase()` sudah memasang Secure di produksi. Untuk stack satu origin
 * (nginx mem-proxy /api/v1) 'lax' cukup dan lebih ketat.
 *
 * Default fungsi tetap 'lax' bila env kosong; compose produksi meneruskan
 * COOKIE_SAMESITE=none secara eksplisit.
 *
 * @param {string} [raw] isi COOKIE_SAMESITE
 * @returns {'lax'|'strict'|'none'}
 */
export function normalizeSameSite(raw) {
  const value = String(raw || 'lax').trim().toLowerCase();
  return ['lax', 'strict', 'none'].includes(value) ? value : 'lax';
}

/** Cookie flags: HttpOnly selalu; Secure kecuali COOKIE_SECURE=false di non-prod.
 *  SameSite: 'lax' default (SPA sama origin). 'none' Wajib utk frontend cross-site
 *  (mis. Vercel → api domain lain) — hanya valid bersama Secure. */
function cookieBase() {
  const isSecure = process.env.COOKIE_SECURE === undefined
    ? process.env.NODE_ENV === 'production'
    : process.env.COOKIE_SECURE === 'true';
  return {
    httpOnly: true,
    sameSite: normalizeSameSite(process.env.COOKIE_SAMESITE),
    secure: isSecure,
    domain: process.env.COOKIE_DOMAIN ? process.env.COOKIE_DOMAIN.replace(/^\./, '') : undefined,
  };
}

export function setAuthCookies(res, accessToken, refreshToken) {
  res.cookie(ACCESS_COOKIE, accessToken, { ...cookieBase(), maxAge: ACCESS_TOKEN_TTL * 1000, path: '/' });
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieBase(), maxAge: REFRESH_TOKEN_TTL * 1000, path: '/' });
}

export function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE, { ...cookieBase(), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...cookieBase(), path: '/' });
}

/**
 * Port getCookie dari api/_lib/auth.js — baca header cookie manual
 * (fallback bila cookie-parser tidak dipasang di suatu route).
 */
export function getCookie(req, name) {
  if (req.cookies && req.cookies[name] !== undefined) return req.cookies[name];
  const cookieHeader = req.headers.cookie || '';
  const parts = cookieHeader.split(';').map((part) => part.trim());
  const prefix = `${name}=`;
  const hit = parts.find((part) => part.startsWith(prefix));
  return hit ? decodeURIComponent(hit.slice(prefix.length)) : '';
}

function extractAccessToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) return authHeader.slice(7).trim();
  return getCookie(req, ACCESS_COOKIE) || '';
}

/** Payload user publik (tanpa hash/PII). */
export function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    role: row.role,
    // `eo_tenant` memakai daftar ini untuk memfilter halaman survey-nya di klien;
    // server tetap penentu akhir (lihat canAccessSurveyEvent).
    assigned_events: Array.isArray(row.assigned_events) ? row.assigned_events : [],
  };
}

export async function signAccess(user) {
  return new SignJWT({ role: user.role, email: user.email, display_name: user.display_name, typ: 'access', ver: tokenVersionOf(user) })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL}s`)
    .sign(secretKey());
}

export async function signRefresh(userId, tokenVersion = 0, session = {}) {
  const payload = { typ: 'refresh', ver: normalizeTokenVersion(tokenVersion) };
  if (session?.jti) {
    payload.jti = String(session.jti);
    payload.fam = String(session.familyId || session.jti);
  }
  const jwt = new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${REFRESH_TOKEN_TTL}s`);
  if (session?.jti) jwt.setJti(String(session.jti));
  return jwt.sign(secretKey());
}

/**
 * Terbitkan refresh token dengan jti + family_id sesi baru dan catat di
 * `refresh_sessions`. Family yang sama dipakai ulang saat rotasi sehingga
 * reuse jti lama bisa mencabut seluruh rantai.
 */
export async function createRefreshSession(user, familyId = randomUUID()) {
  const jti = randomUUID();
  await db.query(
    'INSERT INTO refresh_sessions (jti, family_id, user_id) VALUES ($1, $2, $3)',
    [jti, familyId, user.id],
  );
  const token = await signRefresh(user.id, user.token_version, { jti, familyId });
  return { token, jti, familyId };
}

/** Cabut seluruh family + naikkan token_version (access token ikut mati). */
async function revokeRefreshFamily(familyId, userId) {
  try {
    await db.query(
      'UPDATE refresh_sessions SET revoked_at = NOW() WHERE family_id = $1 AND revoked_at IS NULL',
      [familyId],
    );
    await db.query(
      'UPDATE users SET token_version = token_version + 1 WHERE id = $1',
      [userId],
    );
  } catch (err) {
    console.error('[auth] gagal mencabut family refresh:', err?.code || err?.message || err);
  }
}

/**
 * Validasi jti refresh terhadap tabel sesi.
 * @returns {Promise<{ familyId: string | null } | null>}
 */
async function validateRefreshSession(user, payload) {
  // Token legacy (sebelum kolom/tabel sesi ada) tidak punya jti: tetap
  // diizinkan sampai diputar, lalu rotasinya otomatis membuat sesi baru.
  if (!payload?.jti) return { familyId: null };

  const jti = String(payload.jti);
  const { rows } = await db.query(
    'SELECT jti, family_id, user_id, rotated_at, revoked_at FROM refresh_sessions WHERE jti = $1 LIMIT 1',
    [jti],
  );
  const session = rows[0];
  if (!session) return null;
  if (String(session.user_id) !== String(user.id)) return null;
  if (session.revoked_at) {
    await revokeRefreshFamily(String(session.family_id), user.id);
    return null;
  }
  if (session.rotated_at) {
    const rotatedAt = new Date(session.rotated_at).getTime();
    const withinGrace = Number.isFinite(rotatedAt) && Date.now() - rotatedAt <= refreshGraceMs();
    if (!withinGrace) {
      await revokeRefreshFamily(String(session.family_id), user.id);
      return null;
    }
  }
  return { familyId: String(session.family_id) };
}

/**
 * Normalisasi `token_version` dari DB ke angka aman.
 *
 * Token yang diterbitkan SEBELUM kolom ini ada tidak punya claim `ver`. Itu
 * diperlakukan sebagai versi 0 — sama dengan DEFAULT kolom — sehingga deploy
 * tidak memaksa seluruh pengguna login ulang; pencabutan mulai berlaku pada
 * logout/reset berikutnya. Nilai NULL/aneh dari DB juga dipetakan ke 0 supaya
 * perbandingan tidak pernah gagal karena tipe, hanya karena versi.
 */
export function normalizeTokenVersion(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

/** Ambil versi dari baris user (`loadUser` selalu menyertakan kolom ini). */
function tokenVersionOf(user) {
  return normalizeTokenVersion(user?.token_version);
}

/**
 * Verifikasi JWT: algoritma DIPIN ke HS256 dan `typ` WAJIB cocok persis.
 *
 * Tanpa `algorithms`, `jose` menerima algoritma apa pun yang didukung kunci
 * (mis. `HS384`/`HS512` dengan secret yang sama) — permukaan serangan yang
 * tidak kita butuhkan karena kita hanya menerbitkan HS256. Dan `typ` tidak
 * boleh dicek dengan guard truthy (`payload.typ && ...`): token yang tidak
 * membawa `typ` sama sekali lolos ke jalur itu. Di sini `typ` yang hilang
 * otomatis tidak cocok, jadi ditolak.
 */
async function verifyToken(token, expectedTyp) {
  const key = secretKey();
  if (!key || !token) return null;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
    if (payload.typ !== expectedTyp) return null;
    return payload;
  } catch {
    return null;
  }
}

async function loadUser(id) {
  const result = await db.query(
    'SELECT id, email, display_name, role, is_active, token_version, assigned_events FROM users WHERE id = $1',
    [id],
  );
  return result.rows[0] || null;
}

/**
 * Token ini masih berlaku untuk user tersebut?
 *
 * `payload.ver` yang tidak ada dianggap 0 (token pra-migrasi). Token yang
 * versionnya tidak cocok ditolak di kedua jalur.
 */
function tokenVersionMatches(payload, user) {
  return normalizeTokenVersion(payload?.ver) === tokenVersionOf(user);
}

/**
 * Verifikasi sesi: access token (Bearer/cookie) → refresh token bila
 * access kedaluwarsa (rotasi + set cookie baru).
 *
 * Pencabutan: kedua jalur memeriksa claim `ver` terhadap `users.token_version`.
 * Setelah logout (versi naik), access token lama TIDAK lolos fast-path dan
 * refresh token lama TIDAK bisa ditukar — jadi token curian mati seketika,
 * bukan menunggu 30 hari.
 *
 * @returns {Promise<{ user: object } | null>}
 */
export async function authenticate(req, res, { rotateCookies = true } = {}) {
  const key = secretKey();
  if (!key) return null;

  const access = extractAccessToken(req);
  const accessPayload = access ? await verifyToken(access, 'access') : null;
  if (accessPayload && accessPayload.sub) {
    const user = await loadUser(accessPayload.sub);
    if (user && user.is_active && tokenVersionMatches(accessPayload, user)) return { user };
  }

  // Access invalid/expired → coba refresh (rotasi token).
  const refresh = getCookie(req, REFRESH_COOKIE);
  if (!refresh) return null;
  const refreshPayload = await verifyToken(refresh, 'refresh');
  if (!refreshPayload?.sub) return null;

  const user = await loadUser(refreshPayload.sub);
  if (!user || !user.is_active) return null;
  if (!tokenVersionMatches(refreshPayload, user)) return null;

  let session;
  try {
    session = await validateRefreshSession(user, refreshPayload);
  } catch (err) {
    // Tabel belum dimigrasi / DB bermasalah: fail-closed, jangan terbitkan
    // cookie baru tanpa validasi family.
    console.error('[auth] validasi sesi refresh gagal:', err?.code || err?.message || err);
    return null;
  }
  if (!session) return null;

  if (rotateCookies) {
    try {
      // Rotasi: tandai jti lama sudah diputar DULU, baru terbitkan jti baru
      // di family yang sama. Urutan ini memastikan kegagalan insert tidak
      // meninggalkan jti lama yang masih tampak belum pernah dipakai; bila
      // insert gagal, retry masih bisa memakai jti lama selama grace window.
      if (refreshPayload.jti) {
        await db.query(
          'UPDATE refresh_sessions SET rotated_at = NOW() WHERE jti = $1 AND rotated_at IS NULL',
          [String(refreshPayload.jti)],
        );
      }
      const next = await createRefreshSession(user, session.familyId || undefined);
      const accessToken = await signAccess(user);
      setAuthCookies(res, accessToken, next.token);
    } catch (err) {
      console.error('[auth] rotasi refresh gagal:', err?.code || err?.message || err);
      return null;
    }
  }
  return { user };
}

/**
 * Middleware requireRole — mirror requireAuth(api/_lib/auth.js) default.
 * allowedRoles default ['superadmin','admin'].
 */
export function requireRole(allowedRoles = STAFF_ROLES) {
  return async (req, res, next) => {
    let auth;
    try {
      auth = await authenticate(req, res);
    } catch (err) {
      if (err?.code === 'DB_UNAVAILABLE') return next(err);
      return res.status(500).json({ success: false, error: 'Gagal memverifikasi sesi' });
    }
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Tidak terautentikasi — silakan login' });
    }
    if (!allowedRoles.includes(auth.user.role)) {
      // Pesan generik: daftar role internal tidak boleh bocor ke klien.
      return res.status(403).json({
        success: false,
        error: 'Akses ditolak. Akunmu tidak punya izin untuk tindakan ini.',
      });
    }
    req.auth = auth;
    next();
  };
}

/**
 * Samarkan email untuk role read-only (demo): `sindi@mail.com` → `s***i@mail.com`.
 * Domain dibiarkan agar struktur tetap terbaca, identitas tidak.
 */
export function maskEmail(email) {
  if (typeof email !== 'string' || !email.includes('@')) return email;
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] ?? ''}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

/**
 * Samarkan nama orang untuk role read-only (demo): tiap kata disisakan huruf
 * pertama, sisanya bintang. `Budi Santoso` → `B***i S***o`. Dipakai bersama
 * {@link maskEmail}/{@link maskPhone} agar akun demo melihat bentuk data tanpa
 * identitas pemiliknya.
 */
export function maskName(name) {
  if (typeof name !== 'string' || name.trim() === '') return name;
  return name
    .split(/(\s+)/)
    .map((part) => {
      if (/^\s+$/.test(part) || part.length <= 1) return part;
      return `${part[0]}***${part[part.length - 1]}`;
    })
    .join('');
}

/**
 * Samarkan nomor telepon: sisakan 4 digit terakhir, sisanya bintang.
 * `081234567890` → `********7890`. Non-digit dibiarkan apa adanya.
 */
export function maskPhone(phone) {
  if (typeof phone !== 'string' || phone.trim() === '') return phone;
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 4) return '*'.repeat(digits.length);
  return `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}`;
}

/**
 * Samarkan pola PII (email, nomor telepon panjang, NIK 16 digit) di dalam teks
 * bebas — mis. `message`/`internal_notes` lead sponsor untuk role demo. Nama
 * orang tidak bisa dideteksi andal dari teks bebas tanpa salah samar, jadi
 * hanya pola berstruktur yang ditutup.
 */
export function redactPiiText(text) {
  if (typeof text !== 'string' || text === '') return text;
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (email) => maskEmail(email))
    .replace(/(?<!\d)(\+?\d[\d\s().-]{7,}\d)(?!\d)/g, (phone) => maskPhone(phone))
    .replace(/(?<!\d)(\d{16})(?!\d)/g, (nik) => `${nik.slice(0, 4)}${'*'.repeat(8)}${nik.slice(-4)}`);
}

/** Public user row → session payload (untuk /auth/me dan /auth/login). */
export const sessionUserPayload = publicUser;

/**
 * PII strip helper — buang field sensitif dari row (untuk tenant_relation
 * dan endpoint publik). Mengembalikan salinan row TANPA field tersebut.
 * @param {object|null|undefined} row
 * @param {string[]} [fields] nama kolom yang dihapus
 */
export function stripPii(row, fields = ['pic', 'phone', 'pic_name', 'pic_phone', 'tenant_email', 'tenant_phone', 'email']) {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };
  for (const f of fields) delete out[f];
  return out;
}

/**
 * Kunci yang nilainya dianggap NAMA orang (disamarkan `maskName`). Ancore ketat
 * (`^…$`) supaya tidak over-mask: `nama` dan seluruh `nama_*` (mis.
 * `nama_pic`), plus varian kontak orang.
 *
 * Varian huruf kecil dari kunci `LetterRequestItem` (payload surat di klien)
 * ikut didaftarkan karena pencocokan memakai flag `/i`: `namaEO` → `namaeo`,
 * `penanggungJawab` → `penanggungjawab`.
 */
const PII_NAME_KEY = /^(pic|contact|contact_name|contactname|pic_name|leasing_pic|marcomm_pic|respondent_name|nama|nama_.*|kontak|penanggungjawab|penanggung_jawab|nama_eo|namaeo|menyetujuinama|menyetujuiorg)$/i;
/** Kunci nomor telepon / nomor rekening (disamarkan `maskPhone`). `nomorHp`/`nohp` = field SIK, `vaBank` = nomor VA surat. */
const PII_PHONE_KEY = /^(phone|pic_phone|tenant_phone|respondent_phone|telepon|telp|hp|no_hp|nohp|nomorhp|nomortelepon|nomor_telepon|notelp|vabank)$/i;
/** Kunci email (disamarkan `maskEmail`). */
const PII_EMAIL_KEY = /^(email|tenant_email|respondent_email)$/i;
/**
 * Kunci alamat (disamarkan TOTAL jadi `***`). Alamat jalan + nomor tidak bisa
 * disamarkan sebagian tanpa masih menunjuk satu lokasi; beda dengan nama,
 * strukturnya tidak dibutuhkan untuk memahami isi surat.
 */
const PII_ADDRESS_KEY = /^(alamat|alamateo|alamat_eo)$/i;

/** Nilai pengganti untuk field alamat pada payload demo. */
const MASKED_ADDRESS = '***';

/**
 * Samarkan PII secara rekursif — untuk payload bersarang seperti
 * `generated_letters.letter_data` (JSONB) yang memuat blok PIC/tenant di
 * kedalaman tak tentu.
 *
 * Objek/array ditelusuri; setiap kunci yang cocok salah satu pola di atas
 * nilainya diganti versi tersamar (string saja — nilai non-string dibiarkan
 * agar tipe data tidak berubah diam-diam). Salinan baru dibuat, argumen tidak
 * dimutasi.
 *
 * @param {unknown} value
 * @returns {unknown} salinan dengan PII tersamar
 */
export function maskPiiDeep(value) {
  if (Array.isArray(value)) return value.map(maskPiiDeep);
  if (!value || typeof value !== 'object') return value;

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (typeof val === 'string' && val !== '') {
      if (PII_ADDRESS_KEY.test(key)) { out[key] = MASKED_ADDRESS; continue; }
      if (PII_EMAIL_KEY.test(key)) { out[key] = maskEmail(val); continue; }
      if (PII_PHONE_KEY.test(key)) { out[key] = maskPhone(val); continue; }
      if (PII_NAME_KEY.test(key)) { out[key] = maskName(val); continue; }
    }
    out[key] = maskPiiDeep(val);
  }
  return out;
}

/**
 * Catat aktivitas admin — fire-and-forget (tidak menggagalkan request).
 * @param {object|null} user      req.auth?.user
 * @param {string} action         mis. 'create_event'
 * @param {string} [resourceType]
 * @param {string} [resourceId]
 * @param {object|null} [details]
 * @param {object} [req]
 */
export async function logActivity(user, action, resourceType, resourceId, details, req) {
  try {
    // IP via clientIp bersama (X-Real-IP hasil real_ip nginx; XFF mentah diabaikan).
    const ip = clientIp(req || {});
    await db.query(
      `INSERT INTO activity_logs (user_id, user_email, action, resource_type, resource_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        user?.id || null,
        user?.email || 'unknown',
        action,
        resourceType || null,
        resourceId || null,
        details ? JSON.stringify(details) : null,
        ip,
      ],
    );
  } catch (err) {
    // Fire-and-forget — jangan sampai memutus request utama.
    console.error('[logActivity] gagal:', err.message);
  }
}
