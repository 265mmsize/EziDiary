const { spawn, spawnSync } = require('node:child_process');
const path = require('node:path');
const { createServer } = require('vite');

async function main() {
  const compilation = spawnSync(process.execPath, [
    require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.electron.json',
  ], { stdio: 'inherit' });
  if (compilation.status !== 0) process.exit(compilation.status || 1);

  const server = await createServer();
  try {
    await server.listen();
  } catch (error) {
    await server.close();
    throw error;
  }
  server.printUrls();
  const env = { ...process.env, EZIDIARY_DEV: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(require('electron'), [path.resolve('.'), ...process.argv.slice(2)], {
    stdio: 'inherit',
    env,
  });
  const shutdown = () => child.kill();
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  child.on('error', async (error) => {
    console.error(error);
    await server.close();
    process.exitCode = 1;
  });
  child.on('exit', async (code) => {
    await server.close();
    process.exitCode = code ?? 0;
  });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
