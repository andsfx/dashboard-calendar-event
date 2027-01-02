// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('../sync-local-db.mjs', import.meta.url));
let workspace;
const preload = new URL('./fixtures/localDocker.mjs', import.meta.url).href;
let env;

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), 'metmal-sync-guard-'));

  env = {
    SystemRoot: process.env.SystemRoot || process.env.SYSTEMROOT || '',
    DATABASE_URL: 'postgres://metmal_local:fixture-only@127.0.0.1:55432/metmal_local',
    ADMIN_EMAIL: 'dev@localhost', ADMIN_PASSWORD: 'fixture-only-password',
    FIXTURE_ENDPOINT: 'npipe:////./pipe/kiri', FIXTURE_IPS: '0.0.0.0',
    FIXTURE_LOG: join(workspace, 'calls.jsonl'),
  };

});

afterEach(() => {
  rmSync(workspace, { recursive: true, force: true });
});

function runCli(errorPattern) {
  const result = spawnSync(process.execPath, ['--import', preload, script], {
    cwd: workspace, env, encoding: 'utf8', timeout: 5000,
  });
  expect(result.error?.message).toBeUndefined();
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(errorPattern);
  expect(result.stdout).not.toContain('[1/4]');
  expect(existsSync(join(workspace, '.deploy'))).toBe(false);
  const calls = existsSync(env.FIXTURE_LOG)
    ? readFileSync(env.FIXTURE_LOG, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
  expect(calls.every(({ command, args }) => command === 'docker' && !args.includes('exec'))).toBe(true);
  return calls;
}

describe('smoke CLI sync-local-db tanpa koneksi eksternal', () => {
  it('mengembalikan exit 1 untuk DOCKER_HOST remote sebelum inspect', () => {
    env.DOCKER_HOST = 'ssh://remote.invalid';
    expect(runCli(/GAGAL:.*Docker.*lokal/)).toEqual([]);
  });

  it.skipIf(process.platform !== 'win32')('menolak Docker_Host remote dengan casing Windows', () => {
    env.Docker_Host = 'ssh://remote.invalid';
    env.FIXTURE_IPS = '127.0.0.1';
    expect(runCli(/GAGAL:.*Docker.*lokal/)).toEqual([]);
  });

  it.skipIf(process.platform !== 'win32')('mendahulukan Docker_Context remote atas DOCKER_HOST lokal di Windows', () => {
    env.Docker_Context = 'remote-context';
    env.DOCKER_HOST = 'unix:///var/run/docker.sock';
    env.FIXTURE_ENDPOINT = 'ssh://remote.invalid';
    env.FIXTURE_IPS = '127.0.0.1';
    const calls = runCli(/GAGAL:.*Docker.*lokal/);
    expect(calls).toHaveLength(1);
    expect(calls[0].args).toContain('remote-context');
  });

  it('menolak context aktif remote sebelum inspect container', () => {
    env.FIXTURE_ENDPOINT = 'ssh://remote.invalid';
    const calls = runCli(/GAGAL:.*Docker.*lokal/);
    expect(calls).toHaveLength(1);
    expect(calls[0].args.slice(0, 2)).toEqual(['context', 'inspect']);
  });

  it('menolak binding wildcard pada context lokal yang dipilih', () => {
    env.DOCKER_CONTEXT = 'local-context';
    env.DOCKER_HOST = 'ssh://ignored.invalid';
    const calls = runCli(/GAGAL:.*loopback/);
    expect(calls).toHaveLength(2);
    expect(calls[0].args).toContain('local-context');
    expect(calls[1].args.slice(0, 2)).toEqual(['--host', env.FIXTURE_ENDPOINT]);
  });

  it('menolak binding wildcard tambahan pada container loopback', () => {
    env.FIXTURE_IPS = '127.0.0.1,::';
    runCli(/GAGAL:.*loopback/);
  });

  it('menolak pengalihan URL dari file lokal sebelum Docker', () => {
    writeFileSync(join(workspace, '.env.development.local'),
      'DATABASE_URL=' + env.DATABASE_URL + '?host=remote.invalid');
    expect(runCli(/GAGAL:.*DATABASE_URL/)).toEqual([]);
  });

  it('menolak URL IPv6 literal sebelum Docker atau snapshot', () => {
    env.DATABASE_URL = 'postgres://metmal_local:fixture-only@[::1]:55432/metmal_local';
    env.FIXTURE_IPS = '::1';
    expect(runCli(/GAGAL:.*(?:IPv6|DATABASE_URL)/)).toEqual([]);
  });

  it('menolak localhost dengan binding IPv6 saja sebelum snapshot', () => {
    env.DATABASE_URL = 'postgres://metmal_local:fixture-only@localhost:55432/metmal_local';
    env.FIXTURE_IPS = '::1';
    const calls = runCli(/GAGAL:.*loopback/);
    expect(calls).toHaveLength(2);
    expect(calls[1].args).toContain('inspect');
  });
});
