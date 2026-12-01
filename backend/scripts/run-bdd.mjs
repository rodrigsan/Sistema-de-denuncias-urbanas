/**
 * Lanzador de pruebas BDD en modo testing.
 *
 * - Fija NODE_ENV=testing antes de que se importe cualquier modulo del backend.
 * - Exige DATABASE_URL_TEST (nunca usa DATABASE_URL como alternativa).
 * - Genera un SESSION_SECRET efimero si no esta definido (no se persiste).
 * - Ejecuta cucumber-js con la configuracion de bdd/cucumber.js.
 * - Reenvia argumentos adicionales a cucumber-js.
 */
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const cucumberPkgDir = dirname(require.resolve('@cucumber/cucumber/package.json'));
const cliPath = join(cucumberPkgDir, 'bin', 'cucumber.js');

process.env.NODE_ENV = 'testing';

if (!process.env.DATABASE_URL_TEST) {
  console.error(
    'ERROR: falta DATABASE_URL_TEST. Las pruebas BDD no usan DATABASE_URL. ' +
      'Defina DATABASE_URL_TEST antes de ejecutar este script.'
  );
  process.exit(1);
}

if (!process.env.SESSION_SECRET) {
  // Secreto efimero del proceso: no se persiste ni se imprime.
  process.env.SESSION_SECRET = randomBytes(32).toString('hex');
}

const child = spawn(
  process.execPath,
  [
    cliPath,
    'bdd/features/*.feature',
    '--config',
    'bdd/cucumber.js',
    ...process.argv.slice(2),
  ],
  {
    stdio: 'inherit',
    env: process.env,
  }
);

child.on('exit', (code) => {
  process.exit(code ?? 1);
});
