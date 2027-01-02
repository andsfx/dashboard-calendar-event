// @vitest-environment node
import { EventEmitter } from 'node:events';
import { PassThrough, Readable, Writable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  spawn: vi.fn(), existsSync: vi.fn(), readFileSync: vi.fn(), mkdirSync: vi.fn(),
  statSync: vi.fn(), createReadStream: vi.fn(), createWriteStream: vi.fn(),
}));
vi.mock('dotenv/config', () => ({}));
vi.mock('node:child_process', () => ({ spawn: mocks.spawn }));
vi.mock('node:fs', () => mocks);

let endpoint;
let info;
let contextFailure;
let calls;
let afterSnapshot;
let replacement;

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  for (const key of ['DOCKER_CONTEXT', 'DOCKER_HOST', 'DOTENV_CONFIG_OVERRIDE', 'PGPORT']) vi.stubEnv(key, '');
  vi.stubEnv('DATABASE_URL', 'postgres://metmal_local:fixture-only@127.0.0.1:55432/metmal_local');
  vi.stubEnv('ADMIN_EMAIL', 'dev@localhost');
  vi.stubEnv('ADMIN_PASSWORD', 'fixture-password-only');
  vi.stubEnv('LOCAL_PG_CONTAINER', 'metmal-local-postgres');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  endpoint = 'npipe:////./pipe/kiri';
  contextFailure = false;
  info = {
    Id: 'a'.repeat(64),
    Config: { Labels: { app: 'metmal-local' }, Env: ['POSTGRES_DB=metmal_local', 'POSTGRES_USER=metmal_local'] },
    NetworkSettings: { Ports: { '5432/tcp': [{ HostIp: '127.0.0.1', HostPort: '55432' }] } },
  };
  calls = [];
  afterSnapshot = () => {};
  replacement = null;
  mocks.existsSync.mockReturnValue(false);
  mocks.statSync.mockReturnValue({ size: 12 });
  mocks.createReadStream.mockImplementation(() => Readable.from(['fixture-dump']));
  mocks.createWriteStream.mockImplementation(() => new Writable({ write(_chunk, _encoding, done) { done(); } }));
  mocks.spawn.mockImplementation((command, args, options = {}) => {
    const safeOptions = { ...options };
    if (options.env) {
      safeOptions.env = Object.fromEntries(
        ['DOCKER_CONTEXT', 'DOCKER_HOST', 'DATABASE_URL', 'DOTENV_CONFIG_OVERRIDE', 'ADMIN_PASSWORD']
          .map((key) => [key, options.env[key]]),
      );
    }
    calls.push({ command, args, options: safeOptions });
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(),
    });
    const finish = (output = '', code = 0) => {
      child.stdout.end(output);
      child.stderr.end();
      child.emit('close', code);
    };
    queueMicrotask(() => {
      if (command === 'docker' && args.includes('context')) {
        finish(JSON.stringify(endpoint), contextFailure ? 1 : 0);
      } else if (command === 'docker' && args.includes('inspect')) {
        finish(JSON.stringify(replacement && args.at(-1) === 'metmal-local-postgres' ? replacement : info));
      } else if (command === 'docker' && args.includes('pg_restore')) {
        child.stdin.resume();
        child.stdin.on('finish', () => finish());
      } else if (command === 'docker' && args.includes('psql')) {
        finish('events=1 users=1 surveys=1 registrations=1');
      } else if (command === 'ssh') {
        afterSnapshot();
        finish('fixture-dump');
      } else if (command === process.execPath) {
        finish();
      } else {
        child.emit('error', new Error('Unexpected fixture command'));
      }
    });
    return child;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function invoke() {
  const { main } = await import('../sync-local-db.mjs');
  return main();
}

async function expectPreflightRejection(pattern) {
  const error = await invoke().then(() => null, (reason) => reason);
  const writes = calls.filter(({ command, args }) => command !== 'docker' || args.includes('exec'));
  expect(writes.map(({ command }) => command)).toEqual([]);
  expect(mocks.mkdirSync).not.toHaveBeenCalled();
  expect(mocks.createWriteStream).not.toHaveBeenCalled();
  expect(error).toBeInstanceOf(Error);
  expect(error.message).toMatch(pattern);
}

describe('preflight sync database lokal', () => {
  it.each(['ssh://remote.invalid', 'tcp://remote.invalid:2376', 'tcp://127.0.0.1:2375'])
    ('menolak DOCKER_HOST %s sebelum snapshot atau restore', async (host) => {
      vi.stubEnv('DOCKER_HOST', host);
      await expectPreflightRejection(/Docker.*lokal/i);
    });

  it('memeriksa context yang mengalahkan DOCKER_HOST lokal', async () => {
    vi.stubEnv('DOCKER_CONTEXT', 'remote-context');
    vi.stubEnv('DOCKER_HOST', 'unix:///var/run/docker.sock');
    endpoint = 'ssh://remote.invalid';
    await expectPreflightRejection(/Docker.*lokal/i);
    expect(calls[0].args).toContain('remote-context');
  });

  it.each(['unix://remote.invalid/var/run/docker.sock', 'npipe:////remote.invalid/pipe/docker_engine', 'garbage', ''])
    ('menolak endpoint context %s', async (value) => {
      endpoint = value;
      await expectPreflightRejection(/Docker.*lokal/i);
    });

  it('berhenti bila context tidak bisa diperiksa', async () => {
    contextFailure = true;
    await expectPreflightRejection(/Docker.*diperiksa/i);
  });

  it.each(['0.0.0.0', '::', '', '192.0.2.10'])
    ('menolak binding Postgres %s', async (host) => {
      info.NetworkSettings.Ports['5432/tcp'][0].HostIp = host;
      await expectPreflightRejection(/loopback/i);
    });

  it('menolak binding publik tambahan meski binding lokal cocok', async () => {
    info.NetworkSettings.Ports['5432/tcp'].push({ HostIp: '0.0.0.0', HostPort: '65432' });
    await expectPreflightRejection(/loopback/i);
  });

  it('menolak port lokal yang berbeda', async () => {
    info.NetworkSettings.Ports['5432/tcp'][0].HostPort = '65432';
    await expectPreflightRejection(/loopback/i);
  });

  it('menolak keluarga alamat binding yang berbeda dari URL', async () => {
    info.NetworkSettings.Ports['5432/tcp'][0].HostIp = '::1';
    await expectPreflightRejection(/loopback/i);
  });

  it('tetap memerlukan label lokal', async () => {
    info.Config.Labels = {};
    await expectPreflightRejection(/label app=metmal-local/i);
  });

  it('tetap mencocokkan database dan user container', async () => {
    info.Config.Env = ['POSTGRES_DB=other', 'POSTGRES_USER=metmal_local'];
    await expectPreflightRejection(/database[/]user/i);
  });

  it.each([
    'postgres://metmal_local:p@remote.invalid:55432/metmal_local',
    'postgres://metmal_local:p@127.0.0.1:55432/metmal_local?host=remote.invalid',
    'postgres://metmal_local:p@127.0.0.1:55432/metmal_local?port=65432',
    'postgres://metmal_local:p@127.0.0.1:55432/metmal_local?user=other',
    'https://metmal_local:p@127.0.0.1:55432/metmal_local',
    'postgres://metmal_local:p@127.0.0.1:55432/metmal_local#fragment',
    'postgres://other:p@127.0.0.1:55432/other',
  ])('menolak URL yang dapat berbeda dari target restore (%#)', async (url) => {
    vi.stubEnv('DATABASE_URL', url);
    if (new URL(url).pathname === '/other') info.Config.Env = ['POSTGRES_DB=other', 'POSTGRES_USER=other'];
    await expectPreflightRejection(/DATABASE_URL/i);
    expect(calls).toEqual([]);
  });

  it.each(['unix:///var/run/docker.sock', 'npipe:////./pipe/kiri'])
    ('memakai endpoint lokal %s yang sama hingga restore selesai', async (host) => {
      endpoint = host;
      vi.stubEnv('DOCKER_CONTEXT', 'local-context');
      vi.stubEnv('DOCKER_HOST', 'ssh://ignored.invalid');
      afterSnapshot = () => {
        vi.stubEnv('DOCKER_CONTEXT', 'changed-to-remote');
        vi.stubEnv('DOCKER_HOST', 'ssh://changed.invalid');
      };
      await invoke();
      expect(calls[0].args).toContain('local-context');
      const operations = calls.filter(({ command, args }) => command === 'docker' && !args.includes('context'));
      expect(operations).toHaveLength(5);
      for (const call of operations) {
        expect(call.args.slice(0, 2)).toEqual(['--host', host]);
        expect(call.options.env.DOCKER_CONTEXT).toBeUndefined();
        expect(call.options.env.DOCKER_HOST).toBeUndefined();
      }
      expect(operations.some(({ args }) => args.includes('pg_restore'))).toBe(true);
    });

  it('memakai DOCKER_HOST lokal saat context tidak dipilih', async () => {
    const host = 'unix:///run/user/1000/docker.sock';
    vi.stubEnv('DOCKER_HOST', host);
    await invoke();
    expect(calls.filter(({ args }) => args.includes('context'))).toEqual([]);
    expect(calls.find(({ args }) => args.includes('pg_restore')).args.slice(0, 2)).toEqual(['--host', host]);
  });

  it('menolak IPv6 literal sebelum snapshot karena create-admin belum mendukungnya', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://metmal_local:p@[::1]:55432/metmal_local');
    info.NetworkSettings.Ports['5432/tcp'][0].HostIp = '::1';
    await expectPreflightRejection(/IPv6|DATABASE_URL/i);
  });

  it('menjalankan seluruh query dan restore dengan env bersih serta socket Postgres lokal', async () => {
    info.Config.Env.push(
      'PGHOST=remote.invalid', 'PGHOSTADDR=192.0.2.1', 'PGPORT=65432',
      'PGSERVICE=remote-service', 'PGSERVICEFILE=/fixture/service.conf',
      'PGOPTIONS=-c session_preload_libraries=fixture',
    );
    await invoke();
    const operations = calls.filter(({ command, args }) => command === 'docker' && args.includes('exec'));
    expect(operations).toHaveLength(3);
    for (const { args } of operations) {
      expect(args.slice(args.indexOf('exec') + 1, args.indexOf('exec') + 7))
        .toEqual(['-i', 'a'.repeat(64), 'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin', args.includes('psql') ? 'psql' : 'pg_restore']);
      expect(args.slice(args.indexOf('-h'), args.indexOf('-h') + 4))
        .toEqual(['-h', '/var/run/postgresql', '-p', '5432']);
      if (args.includes('psql')) expect(args).toContain('-X');
    }
  });

  it('tetap memakai ID yang diperiksa bila nama container dipakai ulang saat snapshot', async () => {
    afterSnapshot = () => { replacement = { ...info, Id: 'b'.repeat(64) }; };
    await invoke();
    const operations = calls.filter(({ command, args }) => command === 'docker' && args.includes('exec'));
    expect(operations).toHaveLength(3);
    for (const { args } of operations) {
      expect(args).toContain('a'.repeat(64));
      expect(args).not.toContain('metmal-local-postgres');
      expect(args).not.toContain('b'.repeat(64));
    }
  });

  it.each([undefined, '', 'invalid-id'])('menolak ID container yang tidak sah (%s)', async (id) => {
    info.Id = id;
    await expectPreflightRejection(/ID container/i);
  });

  it('mengarahkan admin ke binding IPv4 konkret saat URL memakai localhost', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://metmal_local:p@localhost:55432/metmal_local');
    await invoke();
    const childEnv = calls.find(({ command }) => command === process.execPath).options.env;
    expect(new URL(childEnv.DATABASE_URL).hostname).toBe('127.0.0.1');
  });

  it('menolak localhost yang hanya memiliki binding IPv6 sebelum snapshot', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://metmal_local:p@localhost:55432/metmal_local');
    info.NetworkSettings.Ports['5432/tcp'][0].HostIp = '::1';
    await expectPreflightRejection(/IPv4|loopback/i);
  });

  it('membatalkan admin bila binding container berubah selama snapshot', async () => {
    afterSnapshot = () => { info.NetworkSettings.Ports['5432/tcp'] = []; };
    await expect(invoke()).rejects.toThrow(/loopback/i);
    expect(calls.filter(({ command }) => command === process.execPath)).toEqual([]);
  });

  it('meneruskan URL tervalidasi dan port default eksplisit ke create-admin', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://metmal_local:p@localhost/metmal_local');
    vi.stubEnv('PGPORT', '65432');
    vi.stubEnv('DOTENV_CONFIG_OVERRIDE', 'true');
    info.NetworkSettings.Ports['5432/tcp'][0].HostPort = '5432';
    await invoke();
    const childEnv = calls.find(({ command }) => command === process.execPath).options.env;
    expect(new URL(childEnv.DATABASE_URL).port).toBe('5432');
    expect(childEnv.DOTENV_CONFIG_OVERRIDE).toBe('');
    expect(childEnv.ADMIN_PASSWORD).toBe('fixture-password-only');
  });

  it('memakai URL dan password file lokal meski env proses berubah saat snapshot', async () => {
    const url = 'postgresql://metmal_local:file-only@127.0.0.1:55432/metmal_local';
    mocks.existsSync.mockReturnValue(true);
    mocks.readFileSync.mockReturnValue([
      'DATABASE_URL=' + url, 'ADMIN_EMAIL=dev@localhost', 'ADMIN_PASSWORD=file-fixture-only',
    ].join(String.fromCharCode(10)));
    vi.stubEnv('DATABASE_URL', 'postgres://remote.invalid/production');
    afterSnapshot = () => vi.stubEnv('DATABASE_URL', 'postgres://changed.invalid/production');
    await invoke();
    const childEnv = calls.find(({ command }) => command === process.execPath).options.env;
    expect(childEnv.DATABASE_URL).toBe(url);
    expect(childEnv.ADMIN_PASSWORD).toBe('file-fixture-only');
  });
});
