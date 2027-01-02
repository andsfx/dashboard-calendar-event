import cp from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { appendFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';

cp.spawn = (command, args) => {
  appendFileSync(process.env.FIXTURE_LOG, JSON.stringify({ command, args }) + '\n');
  if (command !== 'docker' || args.includes('exec')) throw new Error('Side effect ditolak fixture');
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough() });
  queueMicrotask(() => {
    const result = args.includes('context') ? process.env.FIXTURE_ENDPOINT : {
      Id: 'a'.repeat(64),
      Config: { Labels: { app: 'metmal-local' }, Env: ['POSTGRES_DB=metmal_local', 'POSTGRES_USER=metmal_local'] },
      NetworkSettings: { Ports: { '5432/tcp': process.env.FIXTURE_IPS.split(',').map(HostIp => ({ HostIp, HostPort: '55432' })) } },
    };
    child.stdout.end(JSON.stringify(result));
    child.stderr.end();
    child.emit('close', 0);
  });
  return child;
};
syncBuiltinESMExports();
