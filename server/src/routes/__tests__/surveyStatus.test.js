// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import router from '../survey.js';

const state = vi.hoisted(() => ({ event: true, config: null }));
const query = vi.hoisted(() => vi.fn());
vi.mock('../../db.js', () => ({ db: { query } }));

let requestNumber = 0;

async function statusRequest(eventId, ip = `192.0.2.${++requestNumber}`) {
  const route = router.stack.find(layer => layer.route?.path === '/status' && layer.route.methods.get)?.route;
  if (!route) throw new Error('GET /status tidak tersedia');
  const req = {
    method: 'GET', url: '/status', query: eventId === undefined ? {} : { event_id: eventId },
    headers: {}, ip, socket: { remoteAddress: ip },
  };
  const res = {
    statusCode: 200, body: null, headers: {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
  };
  const next = vi.fn();
  await route.stack[0].handle(req, res, next);
  return { ...res, next };
}

beforeEach(() => {
  state.event = true;
  state.config = null;
  query.mockReset();
  query.mockImplementation(async (sql) => {
    if (sql.includes('FROM events')) return { rows: state.event ? [{ id: 'evt_status' }] : [] };
    if (sql.includes('FROM survey_config')) return { rows: state.config ? [state.config] : [] };
    throw new Error('Query di luar kontrak status survei');
  });
});

describe('GET /survey/status anonim', () => {
  it('membaca survei aktif tanpa cookie dan hanya mengembalikan dua flag publik', async () => {
    state.config = { is_active: true };
    const res = await statusRequest('evt_status');
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ success: true, data: { is_active: true, has_config: true } });
    expect(res.next).not.toHaveBeenCalled();
  });

  it('membedakan survei yang disembunyikan dari event yang belum diatur', async () => {
    state.config = { is_active: false };
    expect((await statusRequest('evt_status')).body).toEqual({
      success: true, data: { is_active: false, has_config: true },
    });
    state.config = null;
    expect((await statusRequest('evt_status')).body).toEqual({
      success: true, data: { is_active: false, has_config: false },
    });
  });

  it.each([undefined, '', '   '])('menolak event_id kosong (%s) tanpa query database', async eventId => {
    const res = await statusRequest(eventId);
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ success: false, error: 'Event survey belum terpilih.' });
    expect(query).not.toHaveBeenCalled();
  });

  it('mengembalikan 404 untuk event yang tidak ada', async () => {
    state.event = false;
    const res = await statusRequest('evt_missing');
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ success: false, error: 'Event tidak ditemukan.' });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('mengirim kegagalan database ke penanganan error, bukan status nonaktif palsu', async () => {
    const failure = new Error('database unavailable');
    query.mockRejectedValueOnce(failure);
    const res = await statusRequest('evt_status');
    expect(res.next).toHaveBeenCalledWith(failure);
    expect(res.body).toBeNull();
  });

  it('membatasi pembacaan anonim setelah 120 permintaan dari IP yang sama', async () => {
    const ip = '198.51.100.121';
    for (let index = 0; index < 120; index++) {
      expect((await statusRequest('evt_status', ip)).statusCode).toBe(200);
    }
    query.mockClear();
    const res = await statusRequest('evt_status', ip);
    expect(res.statusCode).toBe(429);
    expect(res.body).toMatchObject({ success: false });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(query).not.toHaveBeenCalled();
  });
});
