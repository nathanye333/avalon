#!/usr/bin/env node
/**
 * Build, start Avalon in single-port host mode, and open a Cloudflare quick tunnel
 * so friends on the internet can join with one HTTPS link.
 *
 * Requires: Node 20+, npm install already run.
 * Optional: cloudflared on PATH, or npx will download it.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = process.env.PORT ?? '4000';
const healthUrl = `http://127.0.0.1:${port}/health`;

function run(cmd, args, opts = {}) {
  const cwd = opts.cwd ?? root;
  const { cwd: _c, ...rest } = opts;
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: 'inherit',
      shell: true,
      ...rest,
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}`));
    });
  });
}

async function build() {
  console.log('\n=== Building Avalon (shared, web, server) ===\n');
  await run('npm', ['run', 'build:shared']);
  await run('npm', ['run', 'build', '--workspace', '@avalon/web']);
  await run('npm', ['run', 'build', '--workspace', '@avalon/server']);
  const serverDir = path.join(root, 'packages', 'server');
  console.log('\n=== Database migrate (if needed) ===\n');
  await run('npx', ['prisma', 'migrate', 'deploy'], { cwd: serverDir });
}

async function waitForHealth(maxAttempts = 40) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(healthUrl);
      if (res.ok) return;
    } catch {
      /* not ready */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server did not respond at ${healthUrl}`);
}

function startServer() {
  const env = {
    ...process.env,
    SERVE_WEB: '1',
    HOST: '0.0.0.0',
    PORT: port,
  };
  const child = spawn('npm', ['run', 'start', '--workspace', '@avalon/server'], {
    cwd: root,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });
  child.stdout?.on('data', (d) => process.stdout.write(d));
  child.stderr?.on('data', (d) => process.stderr.write(d));
  return child;
}

function startTunnelViaNpx() {
  const args = [
    '-y',
    'cloudflared',
    'tunnel',
    '--url',
    `http://127.0.0.1:${port}`,
  ];
  const child = spawn('npx', args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });

  let printed = false;
  const tryPrintUrl = (chunk) => {
    const text = chunk.toString();
    process.stderr.write(text);
    const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (match && !printed) {
      printed = true;
      const url = match[0];
      console.log('\n' + '='.repeat(60));
      console.log('  SHARE THIS LINK WITH YOUR FRIENDS:');
      console.log(`  ${url}`);
      console.log('='.repeat(60));
      console.log('\n  Keep this terminal open while you play.\n');
    }
  };

  child.stdout?.on('data', tryPrintUrl);
  child.stderr?.on('data', tryPrintUrl);
  return child;
}

async function main() {
  await build();

  console.log('\n=== Starting game server (web + API on port ' + port + ') ===\n');
  const server = startServer();

  const shutdown = () => {
    server.kill('SIGTERM');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await waitForHealth();
  console.log(`\nLocal: http://localhost:${port}\n`);
  console.log('=== Starting tunnel (Cloudflare quick tunnel) ===\n');
  console.log('(First run may download cloudflared via npx — allow a moment.)\n');

  const tunnel = startTunnelViaNpx();

  tunnel.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(
        '\nTunnel exited. Install cloudflared: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/\n' +
          `Or run manually: cloudflared tunnel --url http://127.0.0.1:${port}\n` +
          `While the server is running at http://localhost:${port}\n`
      );
    }
    shutdown();
  });

  server.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error('Server exited unexpectedly.');
    }
    tunnel?.kill('SIGTERM');
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
