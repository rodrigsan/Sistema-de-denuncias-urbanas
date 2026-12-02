/**
 * Step definitions para escenarios de negocio (caja negra).
 *
 * Todas las interacciones son solicitudes HTTP reales contra el servidor
 * Express arrancado en puerto efímero. Las aserciones solo tocan el cuerpo
 * JSON, los códigos de estado y los encabezados de respuesta. Nunca se
 * consultan tablas para verificar resultados.
 *
 * La preparación de datos usa los fixtures existentes (createTestHarness,
 * loginThroughGoogle, loginCitizenWithAlias), que crean usuarios y roles
 * directamente en la base de pruebas. Eso es arrange, no oráculo.
 *
 * Ciclo de vida:
 * - Before(@business): arranca el servidor una sola vez por ejecución, carga
 *   el catálogo de referencia y limpia el estado de ciudadanos.
 * - AfterAll: detiene el servidor, ejecuta la limpieza FK-safe de los datos
 *   creados y cierra el pool de base de datos. Se ejecuta tras TODOS los
 *   escenarios (incluido health), por lo que no interfiere con el health
 *   existente, que usa su propio ciclo de vida en bdd/support/server.js.
 */
import { Before, AfterAll, Given, When, Then, defineParameterType } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { db } from '../../src/config/database.js';
import {
  createTestHarness,
  testSub,
  plusCodeFor,
} from '../../tests/helpers/fixtures.js';

defineParameterType({
  name: 'name',
  regexp: /[A-Za-z0-9_áéíóúñÁÉÍÓÚÑ -]+/,
  transformer: (s) => s,
});

defineParameterType({
  name: 'otro',
  regexp: /[A-Za-z0-9_áéíóúñÁÉÍÓÚÑ -]+/,
  transformer: (s) => s,
});

let baseUrl = null;
let server = null;
let catalog = null;
let started = false;

/** Estado compartido entre pasos de un mismo escenario. */
const citizens = new Map(); // nombre -> { jar, sub, userId }
let currentCitizen = null;  // nombre del ciudadano que actúa en el paso actual

const harness = createTestHarness({ db });

Before({ tags: '@business' }, async () => {
  if (!started) {
    ({ server, baseUrl } = await harness.start());
    started = true;
  }
  citizens.clear();
  currentCitizen = null;

  if (!catalog) {
    const { rows } = await db.query(
      `SELECT c.id AS "categoryId", s.id AS "subcategoryId"
         FROM categories c
         JOIN subcategories s ON s.category_id = c.id
        WHERE c.active = TRUE AND s.active = TRUE
        LIMIT 1`
    );
    catalog = rows[0];
  }
  assert.ok(catalog, 'se necesita al menos una categoría y subcategoría activas');
});

AfterAll(async () => {
  if (started) {
    await harness.stop();
    started = false;
    server = null;
    baseUrl = null;
  }
});

function jarFor(name) {
  const entry = citizens.get(name);
  assert.ok(entry, `no existe un ciudadano autenticado con el nombre "${name}"`);
  return entry.jar;
}

function validComplaintPayload(overrides = {}) {
  const latitude = -17.3895;
  const longitude = -66.1568;
  return {
    title: 'Bache peligroso en la avenida',
    description: 'Hay un bache grande que daña los vehículos cada noche.',
    categoryId: catalog.categoryId,
    subcategoryId: catalog.subcategoryId,
    latitude,
    longitude,
    plusCode: plusCodeFor(latitude, longitude),
    plusCodeSource: 'MANUAL',
    ...overrides,
  };
}

async function postComplaint(jar, payload) {
  return fetch(`${baseUrl}/api/v1/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: jar.header() },
    body: JSON.stringify(payload),
  });
}

async function getJson(response) {
  return response.json().catch(() => null);
}

Given('un servidor API en ejecución', function () {
  assert.ok(baseUrl, 'el servidor BDD no arrancó');
});

Given('un ciudadano autenticado sin alias', async function () {
  const sub = testSub('citizen-no-alias');
  const { jar } = await harness.loginThroughGoogle({ sub });
  const me = await (await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Cookie: jar.header() },
  })).json();
  citizens.set('sin-alias', { jar, sub, userId: me.id });
  currentCitizen = 'sin-alias';
});

Given('un ciudadano autenticado con alias', async function () {
  const { jar, sub } = await harness.loginCitizenWithAlias();
  const me = await (await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Cookie: jar.header() },
  })).json();
  citizens.set('con-alias', { jar, sub, userId: me.id });
  currentCitizen = 'con-alias';
});

Given('dos ciudadanos autenticados con alias: {string} y {string}', async function (nameA, nameB) {
  for (const name of [nameA, nameB]) {
    const { jar, sub } = await harness.loginCitizenWithAlias();
    const me = await (await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: jar.header() },
    })).json();
    citizens.set(name, { jar, sub, userId: me.id });
  }
  currentCitizen = nameA;
});

When('el ciudadano registra una denuncia válida con título {string}', async function (title) {
  const jar = jarFor(currentCitizen);
  const response = await postComplaint(jar, validComplaintPayload({ title }));
  this.lastResponse = response;
  this.lastBody = await getJson(response);
});

When('el ciudadano {name} registra una denuncia con título {string}', async function (name, title) {
  const jar = jarFor(name);
  const response = await postComplaint(jar, validComplaintPayload({ title }));
  this.lastResponse = response;
  this.lastBody = await getJson(response);
});

When('el ciudadano {name} consulta sus denuncias', async function (name) {
  const jar = jarFor(name);
  const response = await fetch(`${baseUrl}/api/v1/citizens/complaints`, {
    headers: { Cookie: jar.header() },
  });
  this.lastResponse = response;
  this.lastBody = await getJson(response);
});

When('el ciudadano intenta aprobar su propia denuncia con unidad municipal inválida', async function () {
  const jar = jarFor(currentCitizen);
  const complaintId = this.lastBody?.id;
  assert.ok(complaintId, 'no se obtuvo un id de denuncia para aprobar');
  const response = await fetch(
    `${baseUrl}/api/v1/moderation/complaints/${complaintId}/approve`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: jar.header(),
      },
      body: JSON.stringify({ municipalUnitId: 'no-es-un-uuid-valido' }),
    }
  );
  this.lastResponse = response;
  this.lastBody = await getJson(response);
});

Then('la respuesta es {int}', function (statusCode) {
  assert.equal(this.lastResponse.status, statusCode);
});

Then('el cuerpo tiene código de error {string}', function (errorCode) {
  const body = this.lastBody;
  assert.ok(body, 'el cuerpo de respuesta no es JSON válido');
  assert.ok(body.error, 'el cuerpo no tiene campo error');
  assert.equal(body.error.code, errorCode);
});

Then('el cuerpo tiene estado {string}', function (expectedStatus) {
  const body = this.lastBody;
  assert.ok(body, 'el cuerpo de respuesta no es JSON válido');
  assert.equal(body.status, expectedStatus);
});

Then('el cuerpo tiene código público con patrón {string}', function (pattern) {
  const body = this.lastBody;
  assert.ok(body, 'el cuerpo de respuesta no es JSON válido');
  assert.ok(body.publicCode, 'el cuerpo no tiene publicCode');
  assert.match(body.publicCode, new RegExp(pattern));
});

Then('el cuerpo tiene método de verificación de ubicación {string}', function (method) {
  const body = this.lastBody;
  assert.ok(body, 'el cuerpo de respuesta no es JSON válido');
  assert.equal(body.locationVerificationMethod, method);
});

Then('el cuerpo tiene gracia con segundos restantes {int} y estado {string}', function (seconds, state) {
  const body = this.lastBody;
  assert.ok(body, 'el cuerpo de respuesta no es JSON válido');
  assert.ok(body.grace, 'el cuerpo no tiene campo grace');
  assert.equal(body.grace.remainingSeconds, seconds);
  assert.equal(body.grace.state, state);
});

Then('el cuerpo tiene una lista de denuncias', function () {
  const body = this.lastBody;
  assert.ok(body, 'el cuerpo de respuesta no es JSON válido');
  assert.ok(Array.isArray(body.complaints), 'el cuerpo no tiene lista de denuncias');
});

Then('la lista contiene exactamente una denuncia titulada {string}', function (title) {
  const body = this.lastBody;
  assert.ok(Array.isArray(body.complaints), 'el cuerpo no tiene lista de denuncias');
  const matches = body.complaints.filter((c) => c.title === title);
  assert.equal(matches.length, 1, `se esperaban exactamente 1 denuncia titulada "${title}", se encontraron ${matches.length}`);
});

// ------------------------------------------------------------------
// Paso nuevo: consultar la última denuncia creada por el ciudadano actual
// ------------------------------------------------------------------
When('el ciudadano {name} consulta su denuncia por identificador', async function (name) {
  const jar = jarFor(name);
  const complaintId = this.lastComplaintId;
  assert.ok(complaintId, 'no se almacenó un identificador de denuncia para consultar');
  const response = await fetch(`${baseUrl}/api/v1/complaints/${complaintId}`, {
    headers: { Cookie: jar.header() },
  });
  this.lastResponse = response;
  this.lastBody = await getJson(response);
});

// ------------------------------------------------------------------
// Paso nuevo: ciudadano B consulta la denuncia almacenada de ciudadano A
// ------------------------------------------------------------------
When('el ciudadano {name} consulta la denuncia de {otro} por identificador', async function (name, otro) {
  const jar = jarFor(name);
  const complaintId = this.lastComplaintId;
  assert.ok(complaintId, 'no se almacenó un identificador de denuncia para consultar');
  const response = await fetch(`${baseUrl}/api/v1/complaints/${complaintId}`, {
    headers: { Cookie: jar.header() },
  });
  this.lastResponse = response;
  this.lastBody = await getJson(response);
});

// ------------------------------------------------------------------
// Paso nuevo: iniciar sesión de edición de la última denuncia creada
// ------------------------------------------------------------------
When('el ciudadano {name} inicia la sesión de edición de su denuncia', async function (name) {
  const jar = jarFor(name);
  const complaintId = this.lastComplaintId;
  assert.ok(complaintId, 'no se almacenó un identificador de denuncia para iniciar sesión de edición');
  const response = await fetch(`${baseUrl}/api/v1/complaints/${complaintId}/edit-session/start`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: jar.header() },
  });
  this.lastResponse = response;
  this.lastBody = await getJson(response);
});

// ------------------------------------------------------------------
// Paso nuevo: cancelar sesión de edición de la última denuncia creada
// ------------------------------------------------------------------
When('el ciudadano {name} cancela la sesión de edición de su denuncia', async function (name) {
  const jar = jarFor(name);
  const complaintId = this.lastComplaintId;
  assert.ok(complaintId, 'no se almacenó un identificador de denuncia para cancelar sesión de edición');
  const response = await fetch(`${baseUrl}/api/v1/complaints/${complaintId}/edit-session/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: jar.header() },
  });
  this.lastResponse = response;
  this.lastBody = await getJson(response);
});

// ------------------------------------------------------------------
// Paso nuevo: obtener una unidad municipal activa por endpoint público
// ------------------------------------------------------------------
Given('un moderador autenticado', async function () {
  const { jar, sub } = await harness.loginModerator();
  const me = await (await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Cookie: jar.header() },
  })).json();
  citizens.set('moderador', { jar, sub, userId: me.id });
  currentCitizen = 'moderador';
});

// ------------------------------------------------------------------
// Paso nuevo: moderador aprueba la última denuncia creada con unidad activa
// ------------------------------------------------------------------
When('el moderador aprueba la denuncia con unidad activa', async function () {
  const jar = jarFor('moderador');
  const complaintId = this.lastComplaintId;
  assert.ok(complaintId, 'no se almacenó un identificador de denuncia para aprobar');

  const unidadesResponse = await fetch(`${baseUrl}/api/v1/municipal-units`, {
    headers: { Cookie: jar.header() },
  });
  assert.equal(unidadesResponse.status, 200, 'no se pudieron obtener unidades municipales');
  const unidadesBody = await unidadesResponse.json();
  assert.ok(Array.isArray(unidadesBody.municipalUnits), 'la respuesta no tiene lista de unidades');
  assert.ok(unidadesBody.municipalUnits.length > 0, 'no hay unidades municipales activas');

  const unidad = unidadesBody.municipalUnits[0];
  assert.ok(unidad.id, 'la unidad seleccionada no tiene identificador');

  const response = await fetch(
    `${baseUrl}/api/v1/moderation/complaints/${complaintId}/approve`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: jar.header(),
      },
      body: JSON.stringify({ municipalUnitId: unidad.id }),
    }
  );
  this.lastResponse = response;
  this.lastBody = await getJson(response);
  this.lastAssignedUnitCode = unidad.code;
});

// ------------------------------------------------------------------
// Paso nuevo: moderador rechaza la última denuncia creada con motivo
// ------------------------------------------------------------------
When('el moderador rechaza la denuncia con motivo {string}', async function (reason) {
  const jar = jarFor('moderador');
  const complaintId = this.lastComplaintId;
  assert.ok(complaintId, 'no se almacenó un identificador de denuncia para rechazar');

  const response = await fetch(
    `${baseUrl}/api/v1/moderation/complaints/${complaintId}/reject`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: jar.header(),
      },
      body: JSON.stringify({ rejectionReason: reason }),
    }
  );
  this.lastResponse = response;
  this.lastBody = await getJson(response);
  this.lastRejectionReason = reason;
  this.lastRejectedComplaintId = complaintId;
});

// ------------------------------------------------------------------
// Paso nuevo: el cuerpo tiene gracia con estado {string} (sin comprobar segundos)
// ------------------------------------------------------------------
Then('el cuerpo tiene gracia con estado {string}', function (expectedState) {
  const body = this.lastBody;
  assert.ok(body, 'el cuerpo de respuesta no es JSON válido');
  assert.ok(body.grace, 'el cuerpo no tiene campo grace');
  assert.equal(body.grace.state, expectedState);
});

// ------------------------------------------------------------------
// Paso nuevo: ciudadano registra y formaliza una denuncia usando el helper existente
// (el helper crea la denuncia por HTTP, acelera su formalización internamente y
// devuelve el objeto ya formalizado; todo el arrange es a través del harness)
// ------------------------------------------------------------------
When('el ciudadano {name} registra y formaliza una denuncia válida con título {string}', async function (name, title) {
  const jar = jarFor(name);
  const complaint = await harness.createFormalizedComplaint(jar, validComplaintPayload({ title }));
  assert.ok(complaint, 'el helper no devolvió la denuncia formalizada');
  assert.ok(complaint.id, 'la denuncia formalizada no tiene identificador');
  this.lastComplaintId = complaint.id;
  this.lastResponse = { status: 200 };
  this.lastBody = complaint;
});

// ------------------------------------------------------------------
// Paso nuevo: verifica unidad asignada contra la obtenida del endpoint público
// ------------------------------------------------------------------
Then('el cuerpo tiene unidad asignada con código obtenido del endpoint público', function () {
  const body = this.lastBody;
  assert.ok(body, 'el cuerpo de respuesta no es JSON válido');
  assert.ok(body.assignedUnit, 'el cuerpo no tiene unidad asignada');
  assert.ok(this.lastAssignedUnitCode, 'no se obtuvo un código de unidad del endpoint público');
  assert.equal(body.assignedUnit.code, this.lastAssignedUnitCode);
});

// ------------------------------------------------------------------
// Paso nuevo: la denuncia rechazada aparece con el motivo esperado en Mis Denuncias
// ------------------------------------------------------------------
Then('la denuncia rechazada tiene el motivo {string}', function (expectedReason) {
  const body = this.lastBody;
  assert.ok(body, 'el cuerpo de respuesta no es JSON válido');
  assert.ok(Array.isArray(body.complaints), 'el cuerpo no tiene lista de denuncias');
  assert.ok(this.lastRejectedComplaintId, 'no se almacenó el identificador de la denuncia rechazada');
  const found = body.complaints.find((c) => c.id === this.lastRejectedComplaintId);
  assert.ok(found, `no se encontró la denuncia rechazada ${this.lastRejectedComplaintId} en Mis Denuncias`);
  assert.equal(found.status, 'REJECTED', 'la denuncia no tiene estado REJECTED en Mis Denuncias');
  assert.equal(found.rejectionReason, expectedReason, 'el motivo de rechazo no coincide');
});
