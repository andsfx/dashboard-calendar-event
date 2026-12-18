/**
 * Kontrak `clientIp` — X-Real-IP hanya dipercaya bila permintaan datang dari
 * proxy tepercaya (TRUSTED_PROXY_CIDRS / default loopback + subnet compose).
 *
 * Latar (tiket #37): sebelumnya header X-Real-IP dibaca tanpa syarat. Saat ini
 * aman karena nginx satu-satunya penerus dan menimpa header; tapi bila
 * arsitektur berubah (api ter-expose publik, proxy baru ditambah tanpa menimpa
 * header), klien bisa mengirim X-Real-IP palsu untuk memecah bucket rate-limit
 * per-IP — satu penyerang = banyak bucket, throttle lolos.
 *
 * @vitest-environment node
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  clientIp,
  enforceRateLimit,
  MAX_RATE_LIMIT_BUCKETS,
  rateLimitBucketCountForTests,
  resetRateLimitBucketsForTests,
} from '../rateLimit.js';

const COMPOSE_PROXY = '172.19.0.5';

function req({ remote, header, ip }) {
  return {
    headers: header ? { 'x-real-ip': header } : {},
    ip,
    socket: { remoteAddress: remote },
  };
}

afterEach(() => {
  delete process.env.TRUSTED_PROXY_CIDRS;
});

describe('clientIp — X-Real-IP hanya dari proxy tepercaya', () => {
  it('permintaan dari proxy compose: X-Real-IP nginx dipakai', () => {
    expect(clientIp(req({ remote: COMPOSE_PROXY, header: '203.0.113.7' })))
      .toBe('203.0.113.7');
  });

  it('permintaan langsung (bukan proxy): header palsu DIABAIKAN, socket yang dipakai', () => {
    expect(clientIp(req({ remote: '198.51.100.23', header: '1.2.3.4' })))
      .toBe('198.51.100.23');
  });

  it('loopback dianggap tepercaya (dev/curl di host)', () => {
    expect(clientIp(req({ remote: '127.0.0.1', header: '203.0.113.7' })))
      .toBe('203.0.113.7');
  });

  it('TRUSTED_PROXY_CIDRS memperluas daftar tepercaya', () => {
    process.env.TRUSTED_PROXY_CIDRS = '10.0.0.0/8';
    expect(clientIp(req({ remote: '10.1.2.3', header: '203.0.113.7' })))
      .toBe('203.0.113.7');
    expect(clientIp(req({ remote: '192.0.2.9', header: '1.2.3.4' })))
      .toBe('192.0.2.9');
  });

  it('entri env tidak valid diabaikan, tidak melempar', () => {
    process.env.TRUSTED_PROXY_CIDRS = 'bukan-cidr, 10.0.0.0/8';
    expect(clientIp(req({ remote: '10.1.2.3', header: '203.0.113.7' })))
      .toBe('203.0.113.7');
  });

  it('tanpa X-Real-IP: req.ip lalu socket, perilaku lama tetap', () => {
    expect(clientIp(req({ remote: '198.51.100.1', ip: '198.51.100.2' })))
      .toBe('198.51.100.2');
    expect(clientIp(req({ remote: '198.51.100.1' }))).toBe('198.51.100.1');
    expect(clientIp(req({ remote: '198.51.100.1', ip: 'unknown' })))
      .toBe('198.51.100.1');
  });

  it('null-safe: req kosong tetap "unknown"', () => {
    expect(clientIp(null)).toBe('unknown');
    expect(clientIp({})).toBe('unknown');
  });
});

describe('enforceRateLimit — hard cap memori & eviksi FIFO (P1-1)', () => {
  afterEach(() => {
    resetRateLimitBucketsForTests?.();
  });

  it('tidak melebihi MAX_RATE_LIMIT_BUCKETS saat dibanjiri IP unik aktif dalam 1 jendela', () => {
    resetRateLimitBucketsForTests();
    const res = {
      statusCode: 200,
      setHeader() { return this; },
      status(c) { this.statusCode = c; return this; },
      json() { return this; },
    };
    const total = MAX_RATE_LIMIT_BUCKETS + 250;
    for (let i = 0; i < total; i++) {
      const a = (i >> 8) & 255;
      const b = i & 255;
      enforceRateLimit(
        { headers: {}, ip: `10.1.${a}.${b}`, socket: { remoteAddress: `10.1.${a}.${b}` } },
        res,
        'flood-test',
        60,
        15 * 60 * 1000,
      );
    }
    expect(rateLimitBucketCountForTests()).toBeLessThanOrEqual(MAX_RATE_LIMIT_BUCKETS);
  });
});
