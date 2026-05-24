#!/usr/bin/env node
/** Build and run single-port host mode (LAN / manual tunnel). */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = process.env.PORT ?? '4000';

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: root,
      stdio: 'inherit',
      shell: true,
      ...opts,
    });
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} failed`))
    );
  });
}

async function main() {
  console.log('\n=== Building ===\n');
  await run('npm', ['run', 'build:shared']);
  await run('npm', ['run', 'build', '--workspace', '@avalon/web']);
  await run('npm', ['run', 'build', '--workspace', '@avalon/server']);
  const serverDir = path.join(root, 'packages', 'server');
  await run('npx', ['prisma', 'migrate', 'deploy'], { cwd: serverDir });

  console.log('\n=== Starting host on port ' + port + ' ===\n');
  console.log(`  Local:  http://localhost:${port}`);
  console.log(`  LAN:    http://<your-LAN-IP>:${port}`);
  console.log('  Internet: npm run host:tunnel\n');

  const child = spawn('npm', ['run', 'start', '--workspace', '@avalon/server'], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, SERVE_WEB: '1', HOST: '0.0.0.0', PORT: port },
  });
  child.on('exit', (c) => process.exit(c ?? 0));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
