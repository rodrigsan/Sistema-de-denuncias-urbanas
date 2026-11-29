/**
 * Lanzador de pruebas del backend en modo testing.
 *
 * - Fija NODE_ENV=testing antes de que se importe cualquier modulo del backend.
 * - Exige DATABASE_URL_TEST (nunca usa DATABASE_URL como alternativa).
 * - Genera un SESSION_SECRET efimero si no esta definido (no se persiste).
 * - Enumera los archivos de pruebas en lugar de confiar en un glob de shell.
 * - Ejecuta node --test de forma secuencial (--test-concurrency=1 por defecto).
 * - Reenvia argumentos adicionales a node --test.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readdirSync } from 'node:fs';
import path from 'node:path';

process.env.NODE_ENV = 'testing';

if (!process.env.DATABASE_URL_TEST) {
  console.error(
    'ERROR: falta DATABASE_URL_TEST. Las pruebas de backend no usan DATABASE_URL. ' +
      'Defina DATABASE_URL_TEST antes de ejecutar este script.'
  );
  process.exit(1);
}

if (!process.env.SESSION_SECRET) {
  // Secreto efimero del proceso: no se persiste ni se imprime.
  process.env.SESSION_SECRET = randomBytes(32).toString('hex');
}

const testsDir = path.resolve('tests');
const files = readdirSync(testsDir)
  .filter((f) => f.endsWith('.test.js'))
  .map((f) => path.join('tests', f))
  .sort();

const EXPECTED_FILE_COUNT = 12;
if (files.length !== EXPECTED_FILE_COUNT) {
  console.error(
    `ERROR: se esperaban ${EXPECTED_FILE_COUNT} suites de pruebas y se encontraron ${files.length}.`
  );
  console.error('Archivos encontrados:', files.join(', '));
  process.exit(1);
}

const extraArgs = process.argv.slice(2);

const child = spawn(process.execPath, ['--test', '--test-concurrency=1', ...extraArgs, ...files], {
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code) => {
  process.exit(code ?? 1);
});
