/**
 * Guardia de identidad de la base de datos de pruebas.
 *
 * Valida, ANTES de cualquier operacion de escritura, que el pool de PostgreSQL
 * conectado sea exactamente la base de pruebas autorizada, que el usuario no sea
 * superusuario y que las extensiones PostGIS y pgcrypto esten habilitadas.
 *
 * Esta consulta es solo de lectura (SELECT). No puede modificar la base de datos
 * ni siquiera en el peor de los casos.
 *
 * @param {import('pg').PoolClient | import('pg').Pool} db - El mismo pool/cliente
 *   que utilizaran las pruebas.
 * @param {object} [opts]
 * @param {string[]} [opts.allowedDatabases] - Lista de nombres de base permitidos.
 *   Por defecto lee TEST_DB_ALLOWED_DATABASES del entorno, o ['denuncias_test'].
 * @param {string} [opts.allowedUser] - Usuario esperado. Por defecto lee
 *   TEST_DB_ALLOWED_USER del entorno, o 'denuncias_test'.
 * @returns {Promise<{ db: string, user: string }>}
 */
export async function assertTestDatabase(db, opts = {}) {
  const allowedDatabases =
    opts.allowedDatabases ??
    (process.env.TEST_DB_ALLOWED_DATABASES
      ? process.env.TEST_DB_ALLOWED_DATABASES.split(',').map((s) => s.trim()).filter(Boolean)
      : ['denuncias_test']);

  const allowedUser =
    opts.allowedUser ?? process.env.TEST_DB_ALLOWED_USER ?? 'denuncias_test';

  const { rows } = await db.query(`
    SELECT
      current_database() AS db_name,
      current_user       AS db_user,
      (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS is_superuser,
      (SELECT count(*)::int FROM pg_extension WHERE extname = 'postgis') AS postgis_enabled,
      (SELECT count(*)::int FROM pg_extension WHERE extname = 'pgcrypto') AS pgcrypto_enabled
  `);

  const r = rows[0];

  if (!allowedDatabases.includes(r.db_name)) {
    const error = new Error(
      `Base de datos no permitida para pruebas: '${r.db_name}'. ` +
      `Permitidas: ${allowedDatabases.join(', ')}. Abortando antes de cualquier escritura.`
    );
    error.code = 'TEST_DATABASE_NOT_ALLOWED';
    throw error;
  }

  if (r.db_user !== allowedUser) {
    const error = new Error(
      `Usuario de base de datos no autorizado para pruebas: '${r.db_user}'. ` +
      `Esperado: '${allowedUser}'. Abortando antes de cualquier escritura.`
    );
    error.code = 'TEST_DATABASE_USER_NOT_ALLOWED';
    throw error;
  }

  if (r.is_superuser === true) {
    const error = new Error(
      `El usuario '${r.db_user}' es superusuario. Las pruebas de backend no pueden ejecutarse con rol de superusuario. Abortando.`
    );
    error.code = 'TEST_DATABASE_SUPERUSER_NOT_ALLOWED';
    throw error;
  }

  if (r.postgis_enabled !== 1) {
    const error = new Error(
      'La base de datos de pruebas no tiene la extension PostGIS habilitada. Abortando.'
    );
    error.code = 'TEST_DATABASE_POSTGIS_MISSING';
    throw error;
  }

  if (r.pgcrypto_enabled !== 1) {
    const error = new Error(
      'La base de datos de pruebas no tiene la extension pgcrypto habilitada. Abortando.'
    );
    error.code = 'TEST_DATABASE_PGCRYPTO_MISSING';
    throw error;
  }

  return { db: r.db_name, user: r.db_user };
}
