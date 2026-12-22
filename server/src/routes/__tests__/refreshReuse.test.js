/**
 * Refresh token reuse detection — family sesi (`refresh_sessions`).
 *
 * Kontrak:
 *   - rotasi pertama menandai jti lama `rotated_at` dan menerbitkan jti baru
 *     di family yang sama;
 *   - refresh paralel dengan jti lama masih diterima selama grace window;
 *   - reuse jti lama di luar grace window mencabut seluruh family dan
 *     menaikkan `users.token_version` (access token ikut mati);
 *   - jti yang tidak dikenal ditolak.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const USER_ID = '33333333-3333-4333-8333-333333333333';

const state = {
  user: null,
  sessions: new Map(),
  queries: [],
};

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params = []) => {
      state.queries.push({ sql, params });
      if (/FROM users/i.test(sql)) {
        const found = state.user && String(params[0]) === String(state.user.id) ? { ...state.user } : null;
        return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
      }
      if (/INSERT INTO refresh_sessions/i.test(sql)) {
        const [jti, familyId, userId] = params;
        state.sessions.set(jti, {
          jti,
          family_id: familyId,
          user_id: userId,
          rotated_at: null,
          revoked_at: null,
        });
        return { rows: [], rowCount: 1 };
      }
      if (/SELECT .* FROM refresh_sessions/i.test(sql)) {
        const row = state.sessions.get(params[0]);
        return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
      }
      if (/UPDATE refresh_sessions SET rotated_at/i.test(sql)) {
        const row = state.sessions.get(params[0]);
        if (row && !row.rotated_at) {
          row.rotated_at = new Date();
          return { rows: [], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      }
      if (/UPDATE refresh_sessions SET revoked_at/i.test(sql)) {
        for (const row of state.sessions.values()) {
          if (row.family_id === params[0] && !row.revoked_at) row.revoked_at = new Date();
        }
        return { rows: [], rowCount: 1 };
      }
      if (/UPDATE users SET token_version = token_version \+ 1/i.test(sql)) {
        if (state.user && String(params[0]) === String(state.user.id)) state.user.token_version += 1;
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }),
  },
}));

vi.stubEnv('JWT_SECRET', 'test-secret-untuk-uji-refresh-reuse');
vi.stubEnv('REFRESH_REUSE_GRACE_MS', '10000');

function makeRes() {
  return {
    cookies: [],
    cookie(name, value) { this.cookies.push([name, value]); return this; },
    clearCookie() { return this; },
    setHeader() { return this; },
    getHeader() { return undefined; },
    status() { return this; },
    json() { return this; },
  };
}

function reqWithRefresh(token) {
  return {
    method: 'GET',
    url: '/',
    headers: { cookie: `sb-refresh-token=${token}` },
    ip: '127.0.0.1',
    socket: {},
    params: {},
    query: {},
  };
}

beforeEach(() => {
  state.user = {
    id: USER_ID,
    email: 'admin@example.com',
    display_name: 'Admin',
    role: 'superadmin',
    is_active: true,
    token_version: 0,
  };
  state.sessions = new Map();
  state.queries = [];
});

describe('refresh token reuse detection', () => {
  it('rotasi pertama menandai jti lama dan menerbitkan jti baru di family sama', async () => {
    const { authenticate, createRefreshSession } = await import('../../auth.js');
    const first = await createRefreshSession(state.user);
    const res = makeRes();

    const auth = await authenticate(reqWithRefresh(first.token), res);

    expect(auth?.user?.id).toBe(USER_ID);
    expect(res.cookies.some(([name]) => name === 'sb-refresh-token')).toBe(true);
    const oldRow = state.sessions.get(first.jti);
    expect(oldRow?.rotated_at).toBeTruthy();
    const freshRows = [...state.sessions.values()].filter((r) => r.jti !== first.jti);
    expect(freshRows).toHaveLength(1);
    expect(freshRows[0]?.family_id).toBe(first.familyId);
  });

  it('refresh paralel dengan jti lama masih diterima selama grace window', async () => {
    const { authenticate, createRefreshSession } = await import('../../auth.js');
    const first = await createRefreshSession(state.user);
    state.sessions.set(first.jti, {
      ...state.sessions.get(first.jti),
      rotated_at: new Date(Date.now() - 1000),
    });

    const auth = await authenticate(reqWithRefresh(first.token), makeRes());
    expect(auth?.user?.id).toBe(USER_ID);
  });

  it('reuse jti lama di luar grace window mencabut family dan menaikkan token_version', async () => {
    const { authenticate, createRefreshSession } = await import('../../auth.js');
    const first = await createRefreshSession(state.user);
    state.sessions.set(first.jti, {
      ...state.sessions.get(first.jti),
      rotated_at: new Date(Date.now() - 60_000),
    });

    const auth = await authenticate(reqWithRefresh(first.token), makeRes());

    expect(auth).toBeNull();
    expect(state.user.token_version).toBe(1);
    for (const row of state.sessions.values()) {
      expect(row.revoked_at).toBeTruthy();
    }
  });

  it('jti yang tidak dikenal ditolak', async () => {
    const { authenticate, signRefresh } = await import('../../auth.js');
    const token = await signRefresh(USER_ID, 0, { jti: 'tidak-ada', familyId: 'fam-x' });

    const auth = await authenticate(reqWithRefresh(token), makeRes());
    expect(auth).toBeNull();
  });
});
