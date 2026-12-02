# Bitácora Técnica — Automatización QA, BDD y Jenkins

**Proyecto:** Sistema de Denuncias Ciudadanas — Municipio de Cercado, Cochabamba  
**Objetivo:** Automatización de pruebas de calidad usando BDD, Cucumber y Jenkins  
**Sistema operativo:** Windows 10  
**Estado:** Etapa 2.4 — Integración de pruebas backend (node:test) validada en Jenkins con `Finished: SUCCESS`  
**Fecha:** 28 de noviembre de 2026

---

## 1. Información general

| Campo | Valor |
|-------|-------|
| Nombre del proyecto | Sistema de Denuncias Ciudadanas — Municipio de Cercado |
| Objetivo de la automatización | Automatizar pruebas de calidad del backend usando BDD, Cucumber y Jenkins, sin modificar funcionalidades existentes. |
| Stack tecnológico | React + Vite (frontend), Node.js + Express (backend), PostgreSQL + PostGIS (base de datos), Leaflet/React-Leaflet (mapas). |
| Herramientas de QA | Cucumber (JavaScript), Gherkin, Vitest (existente), node:test (existente). |
| Herramienta de CI/CD | Jenkins (instalado localmente en Windows 10). |
| Repositorio | GitHub público: https://github.com/rodrigsan/Sistema-de-denuncias-urbanas |

---

## 2. Arquitectura de testing

El proyecto sigue una arquitectura cliente-servidor con separación clara de responsabilidades:

- **Proyecto React + Vite (frontend):** Interfaz de usuario para ciudadanos y moderadores. Consume la API del backend mediante `fetch` con cookies de sesión (`credentials: 'include'`). Las pruebas existentes usan Vitest con Testing Library y jsdom.
- **Backend Node.js + Express:** API REST con arquitectura capas fina (controlador → servicio → repositorio). Toda la lógica de acceso a datos usa consultas SQL parametrizadas con `pg` sobre PostgreSQL + PostGIS.
- **PostgreSQL + PostGIS:** Base de datos relacional con soporte geoespacial para coordenadas de denuncias. Esquema definido en `database/001_initial_schema.sql` y datos iniciales en `002_seed_catalogs.sql`.
- **Cucumber:** Ejecuta escenarios Gherkin en Node.js. Permite escribir pruebas en lenguaje natural que sean legibles para desarrolladores y no desarrolladores.
- **Gherkin:** Lenguaje estructurado para escribir escenarios con palabras clave `Given`, `When`, `Then`, `And`.
- **Jenkins:** Servidor de integración continua que ejecuta el pipeline automáticamente: descarga código, instala dependencias, ejecuta pruebas y archive reportes.
- **GitHub:** Repositorio remoto donde se almacena el código fuente y desde donde Jenkins hace checkout.
- **Reportes JSON:** Cucumber genera `backend/bdd/reports/cucumber.json` con el resultado de cada escenario, listo para ser consumido por Jenkins o herramientas de reporte HTML.

Cada herramienta tiene un propósito definido: Cucumber ejecuta los escenarios, Gherkin los describe, Jenkins los programa, y los reportes JSON evidencian los resultados.

---

## 3. Estrategia BDD

**BDD (Behavior Driven Development)** es una metodología de desarrollo de software que fomenta la colaboración entre desarrolladores, testers y stakeholders no técnicos. Se centra en el comportamiento del sistema desde la perspectiva del usuario.

**Gherkin** es el lenguaje utilizado por Cucumber para escribir escenarios de prueba en formato legible. Sus palabras clave principales son:

| Palabra clave | Propósito |
|---------------|-----------|
| `Feature` | Describe una funcionalidad del sistema. |
| `Scenario` | Describe un caso de uso específico dentro de una característica. |
| `Given` | Establece el contexto inicial o precondiciones. |
| `When` | Describe la acción que ejecuta el usuario o el sistema. |
| `Then` | Declara el resultado esperado tras la acción. |
| `And` | Añade pasos adicionales a `Given`, `When` o `Then`. |

**Step Definitions** son funciones de JavaScript que implementan la lógica detrás de cada paso de Gherkin. Conectan el lenguaje natural con el código real de la aplicación.

Se comenzó con pruebas BDD de **API** (no de navegador) porque:
- Son más rápidas y estables que las pruebas de interfaz gráfica.
- No requieren instalar Playwright ni navegadores en Jenkins.
- El backend ya tiene todos los endpoints implementados y probables.
- Permiten validar toda la lógica de negocio sin depender del frontend.

El primer escenario verifica el endpoint de salud (`GET /api/v1/health`) porque:
- Es el endpoint más simple y estable del sistema.
- No requiere autenticación ni datos de prueba complejos.
- Permite validar que Cucumber puede iniciar el servidor, hacer una petición real y verificar la respuesta.
- Sirve como prueba de concepto antes de agregar escenarios más complejos.

---

## 4. Historial de etapas

### Etapa 1 — Configuración inicial de Cucumber

**Archivos creados:**
- `backend/bdd/features/health.feature` — Escenario Gherkin del health check.
- `backend/bdd/step-definitions/health.steps.js` — Step definitions que consumen la API mediante `fetch`.
- `backend/bdd/support/server.js` — Gestor de ciclo de vida del servidor Express (inicia/detiene en puerto efímero).
- `backend/bdd/cucumber.js` — Configuración de Cucumber con reporte JSON.
- `backend/bdd/reports/` — Directorio para reportes generados.

**Dependencias instaladas:**
- `@cucumber/cucumber` ^13.3.0
- `@cucumber/pretty-formatter` ^4.3.0

**Escenario implementado:** `GET /api/v1/health` debe responder con código 200, estado "ok" y nombre del servicio "denuncias-cercado-api".

**Comando de ejecución:** `npm run test:bdd` desde `backend/`.

**Resultado:** 1 escenario aprobado, 7 pasos aprobados.

### Etapa 2 — Preparación de Jenkins

**Cambios realizados:**
- Se creó `Jenkinsfile` en la raíz del repositorio, compatible con Windows 10 usando `bat`.
- El pipeline ejecuta `npm ci` en `backend/` para instalación reproducible.
- El pipeline ejecuta `npm run test:bdd` para correr Cucumber.
- El pipeline archivea `backend/bdd/reports/cucumber.json` como evidencia.
- Uso de `bat` en lugar de `sh` para compatibilidad con Windows 10.

### Etapa 2.1 — Diagnóstico de variables de entorno

**Hallazgos:**
- Jenkins descargó correctamente el repositorio desde GitHub.
- `npm ci` instaló correctamente las dependencias en `backend/`.
- Cucumber no pudo iniciar porque faltaban las variables `DATABASE_URL` y `SESSION_SECRET`.
- `loadEnv()` en `backend/src/config/env.js` valida que `DATABASE_URL` y `SESSION_SECRET` no sean undefined ni cadenas vacías (líneas 61-63).
- El health check **no necesita conexión real a PostgreSQL**: el endpoint `/api/v1/health` solo devuelve `{ status: 'ok', service: 'denuncias-cercado-api' }` sin tocar la base de datos. Sin embargo, `loadEnv()` se ejecuta al importar el módulo `env`, por lo que las variables deben estar definidas aunque no se usen en este escenario.

### Etapa 2.2 — Solución de variables de entorno

**Cambios realizados:**
- Modificación del `Jenkinsfile` para envolver el paso de ejecución de Cucumber con `withCredentials`.
- Inyección de `SESSION_SECRET` desde credencial de tipo Secret text en Jenkins (ID: `jenkins-session-secret`).
- `DATABASE_URL` se establece como valor de prueba no vacío directamente en el paso `bat` (no es un secreto, no es producción, solo satisface la validación de `loadEnv()`).
- Se mantuvo `NODE_ENV=testing`.
- Se mantuvieron `npm ci` y `npm run test:bdd`.
- Se mantuvo el archivado de `backend/bdd/reports/cucumber.json`.
- Se mantuvo compatibilidad con Windows 10 usando `bat`.

**Archivos modificados:**
- `Jenkinsfile` — Añadido `withCredentials` para `SESSION_SECRET` y `set DATABASE_URL=...` en el paso de ejecución BDD.

**Gestión de credenciales:**
- `SESSION_SECRET` se configura en Jenkins → Manage Jenkins → Credentials como Secret text con ID `jenkins-session-secret`.
- `DATABASE_URL` se define como valor de prueba no sensible directamente en el pipeline, sin almacenar como credencial.

**Pasos manuales realizados en Jenkins:**
- Crear credencial `jenkins-session-secret` (Secret text) en Jenkins.
- Crear el pipeline apuntando al repositorio GitHub y al `Jenkinsfile` en la raíz.
- Ejecutar "Build Now".

**Resultado de la ejecución:**
- Validación de Jenkins completada exitosamente.
- Commit asociado: `1cbc00d515536c60839796a4d049c1563d86276e`.
- Mensaje del commit: "Configure Jenkins test credentials and add QA documentation."
- Primera ejecución del pipeline: `Finished: SUCCESS`.
- Resultado de Cucumber en Jenkins: 1 scenario (1 passed), 7 steps (7 passed).
- Reporte `cucumber.json` archivado como artefacto del build.

### Etapa 2.4 — Integración de pruebas backend (node:test) en Jenkins

**Archivos modificados:**
- `Jenkinsfile` — Nueva etapa `Backend - node:test` después de `Instalar dependencias Backend`; etapa `Ejecutar pruebas BDD Cucumber` migrada de `DATABASE_URL` hardcodeado a `DATABASE_URL_TEST`.
- `backend/src/config/env.js` — En modo `NODE_ENV=testing` no carga `.env` ni usa `DATABASE_URL`; exige `DATABASE_URL_TEST`.
- `backend/package.json` — Scripts `test` y `test:coverage` delegan en el lanzador `run-tests.mjs`.
- `backend/tests/helpers/fixtures.js`, `backend/tests/database.test.js`, `backend/tests/health.test.js` — Integración del guardia de base de datos.
- `backend/.env.example` — Documentación de `DATABASE_URL_TEST`, `TEST_DB_ALLOWED_DATABASES` y `TEST_DB_ALLOWED_USER`.

**Archivos creados:**
- `backend/scripts/run-tests.mjs` — Lanzador de pruebas backend (fuerza `NODE_ENV=testing`, exige `DATABASE_URL_TEST`, ejecuta `node --test --test-concurrency=1`).
- `backend/tests/helpers/db-guard.js` — Guardia de identidad de la base de datos de pruebas (consulta solo de lectura).

**Base de datos exclusiva para Jenkins:**
- Nombre: `denuncias_jenkins_test` (exclusiva de CI, separada de `denuncias_test` usada en local y de la base de desarrollo `prueba`).
- Usuario: `denuncias_jenkins_test` (no superusuario).
- Extensiones habilitadas: `postgis` y `pgcrypto`.

**Credenciales utilizadas por el pipeline:**
- `jenkins-database-url-test` → variable `DATABASE_URL_TEST`.
- `jenkins-session-secret` → variable `SESSION_SECRET`.
- Variables de seguridad fijadas en la etapa: `TEST_DB_ALLOWED_DATABASES=denuncias_jenkins_test` y `TEST_DB_ALLOWED_USER=denuncias_jenkins_test`.

**Commit publicado en GitHub:**
- `d282dab3b53ce3503c146e2cf1a56c20645b4be5` — "Integrar pruebas backend y protección de BD en Jenkins".

**Resultado real de la ejecución en Jenkins:**
- Jenkins descargó exactamente ese commit y ejecutó las siete etapas del pipeline.
- `Backend - node:test`: 136 pruebas aprobadas, 35 suites, 0 fallos, 0 canceladas, 0 omitidas, aproximadamente 13,44 segundos.
- `Frontend - Vitest`: 14 archivos de prueba y 87 pruebas aprobadas, 0 fallos, aproximadamente 16,25 segundos.
- `Ejecutar pruebas BDD Cucumber`: 1 escenario aprobado, 7 steps aprobados, 0 fallos.
- Archivado de reportes y publicación del reporte HTML: ejecutados correctamente.
- Resultado final: `Finished: SUCCESS`.

---

## 5. Resultado de la primera ejecución exitosa de Jenkins

El pipeline de Jenkins se ejecutó correctamente y finalizó con estado **SUCCESS**. Esto significa que todas las etapas del pipeline completaron su ejecución sin errores y que el resultado global del build fue exitoso.

**Detalle de la ejecución:**
- Commit asociado: `1cbc00d515536c60839796a4d049c1563d86276e`
- Mensaje del commit: "Configure Jenkins test credentials and add QA documentation."
- Estado final: `Finished: SUCCESS`

**Etapas ejecutadas por Jenkins y lo que comprobó cada una:**

| Etapa | Qué verificó |
|-------|--------------|
| **Checkout** | Descarga correcta del código fuente desde el repositorio GitHub (`https://github.com/rodrigsan/Sistema-de-denuncias-urbanas`) en la rama configurada. |
| **Instalación de dependencias Backend** | Ejecución correcta de `npm ci` dentro de `backend/`, instalando todas las dependencias listadas en `package-lock.json`, incluyendo `@cucumber/cucumber` y `@cucumber/pretty-formatter`. |
| **Ejecución BDD Cucumber** | Ejecución de `npm run test:bdd` dentro de `backend/`. Inyectó `SESSION_SECRET` desde credencial de Jenkins y estableció `DATABASE_URL` como valor de prueba. Cucumber leyó y ejecutó el escenario Gherkin correctamente. |
| **Frontend - Vitest** | Ejecución de `npm test -- --reporter=verbose` dentro de `frontend/`. Ejecutó 14 archivos de prueba con 87 pruebas, todas aprobadas. |
| **Archivado de reportes** | Archivos `backend/bdd/reports/cucumber.json` y `backend/bdd/reports/cucumber.html` guardados como artefactos del build para consulta posterior. |
| **Publicación de reporte HTML** | El reporte `backend/bdd/reports/cucumber.html` se publica directamente en la interfaz de Jenkins mediante el plugin **HTML Publisher**, disponible como pestaña dedicada sin necesidad de descarga manual. |

**Resultado de Cucumber en Jenkins:**
- 1 scenario (1 passed)
- 7 steps (7 passed)
- Reporte JSON generado en `backend/bdd/reports/cucumber.json` con estado `passed` en todos los pasos.
- Reporte HTML generado en `backend/bdd/reports/cucumber.html` y publicado en la interfaz de Jenkins mediante HTML Publisher.

**Resultado de Vitest en Jenkins:**
- 14 archivos de prueba ejecutados.
- 87 pruebas aprobadas, 0 fallidas.
- Comando ejecutado: `npm test -- --reporter=verbose`.

El estado **SUCCESS** confirma que el pipeline completo funcionó de extremo a extremo: el código se descargó, las dependencias se instalaron, las pruebas BDD se ejecutaron, los reportes JSON y HTML se generaron, se archivaron y el HTML se publicó en la interfaz de Jenkins.

---

## 6. Estructura de archivos

```
proyecto_denuncias/
├── Jenkinsfile                              # Pipeline de CI para Windows 10
├── docs/
│   └── QA-BDD-JENKINS.md                    # Esta bitácora
├── backend/
│   ├── package.json                         # Incluye scripts test, test:coverage y test:bdd
│   ├── scripts/
│   │   └── run-tests.mjs                    # Lanzador secuencial de pruebas node:test
│   ├── bdd/
│   │   ├── features/
│   │   │   ├── health.feature               # Escenario Gherkin de health check
│   │   │   ├── business.feature             # Cuatro escenarios de negocio para ciudadanos y moderadores
│   │   │   └── business-extended.feature    # Cuatro escenarios adicionales de negocio extendidos (A–D)
│   │   ├── step-definitions/
│   │   │   ├── health.steps.js              # Pasos de Cucumber para health
│   │   │   └── business.steps.js            # Step definitions de los escenarios de negocio
│   │   ├── support/
│   │   │   └── server.js                    # Ciclo de vida del servidor Express
│   │   ├── cucumber.js                      # Configuración de Cucumber
│   │   └── reports/
│   │       └── cucumber.json                # Reporte JSON generado
│   ├── src/
│   │   └── config/env.js                    # Validación de variables de entorno
│   └── tests/                               # Pruebas backend con node:test y guardia de BD
│       └── helpers/
│           ├── db-guard.js                  # Guardia de identidad de la base de pruebas
│           └── fixtures.js                  # Harness compartido de pruebas de integración
└── frontend/
    └── ...                                  # Sin cambios en esta etapa
```

---

## 7. Configuración del pipeline

Cada etapa del `Jenkinsfile`:

| Etapa | Descripción |
|-------|-------------|
| **Checkout** | Descarga el código fuente desde el repositorio GitHub configurado. |
| **Instalación de dependencias Backend** | Ejecuta `npm ci` dentro de `backend/` para instalar dependencias de forma reproducible usando `package-lock.json`. |
| **Backend - node:test** | Ejecuta `npm test` dentro de `backend/` mediante el lanzador `scripts/run-tests.mjs`, que aplica `node --test --test-concurrency=1`. Inyecta `DATABASE_URL_TEST` y `SESSION_SECRET` desde credenciales de Jenkins y restringe la base de datos a `denuncias_jenkins_test` mediante `TEST_DB_ALLOWED_DATABASES` y `TEST_DB_ALLOWED_USER`. |
| **Ejecución BDD Cucumber** | Ejecuta `npm run test:bdd` dentro de `backend/`. Inyecta `SESSION_SECRET` y `DATABASE_URL_TEST` desde credenciales de Jenkins y establece `TEST_DB_ALLOWED_DATABASES` y `TEST_DB_ALLOWED_USER` para la base `denuncias_jenkins_test`. |
| **Archivado de reportes** | Guarda `backend/bdd/reports/cucumber.json` y `backend/bdd/reports/cucumber.html` como artefactos del build para consulta posterior. |
| **Publicación de reporte HTML** | Publica `backend/bdd/reports/cucumber.html` en la interfaz de Jenkins mediante el plugin HTML Publisher, disponible como pestaña dedicada sin necesidad de descarga manual. |
| **Acciones posteriores** | En caso de fallo, imprime mensaje indicando que se revise la etapa fallida. Siempre imprime mensaje de finalización. |

---

## 8. Problemas encontrados y soluciones

| Problema | Causa | Solución aplicada | Estado |
|----------|-------|-------------------|--------|
| Cucumber no inicia en Jenkins | Faltan variables `DATABASE_URL` y `SESSION_SECRET` requeridas por `loadEnv()` en `env.js` | Añadir `withCredentials` para `SESSION_SECRET` y `set DATABASE_URL=...` como valor de prueba en el paso `bat` | Resuelto (Jenkins ejecutó SUCCESS) |
| Aviso de Git durante ejecución | El repositorio puede mostrar advertencias de configuración de Git (ej. user.email/user.name) | Git funciona correctamente para checkout; las advertencias no impiden la ejecución | Informativo, no bloqueante |

---

## 9. Evidencias

| Evidencia | Detalle |
|-----------|---------|
| Comando ejecutado localmente | `npm run test:bdd` desde `backend/` |
| Resultado de Cucumber local | 1 scenario passed, 7 steps passed |
| Ruta del reporte JSON | `backend/bdd/reports/cucumber.json` |
| Ruta del reporte HTML | `backend/bdd/reports/cucumber.html` |
| Contenido del reporte JSON | Estado `passed` en todos los pasos, con duraciones y ubicaciones de step definitions |
| Contenido del reporte HTML | Reporte HTML de Cucumber con detalles de ejecución, generado junto al JSON en la misma corrida |
| Resultado de Jenkins | `Finished: SUCCESS` (Build Now ejecutado correctamente en la primera ejecución; HTML Publisher publicó el reporte en la interfaz de Jenkins) |
| Ejecución Vitest en Jenkins | `npm test -- --reporter=verbose` ejecutado exitosamente en `frontend/`; 14 archivos y 87 pruebas aprobadas |
| Ejecución node:test en Jenkins | `npm test` ejecutado mediante `scripts/run-tests.mjs` en `backend/`; 136 pruebas aprobadas, 0 fallidas, 0 canceladas, 0 omitidas, 35 suites, aproximadamente 13,44 segundos, contra la base `denuncias_jenkins_test` |
| Resultado del build de integración | `Finished: SUCCESS` en las siete etapas del pipeline con el commit `d282dab3b53ce3503c146e2cf1a56c20645b4be5` |
| Evidencias pendientes | Ninguna pendiente; todos los reportes (JSON y HTML) se generan, archivan y publican correctamente |

### Formatos de reporte generados

Se generan dos reportes simultáneamente en cada ejecución de Cucumber:

| Formato | Ruta | Propósito |
|---------|------|-----------|
| **JSON** | `backend/bdd/reports/cucumber.json` | Estructura de datos legible por máquina. Contiene el resultado de cada escenario y paso con duraciones y ubicaciones de step definitions. Útil para integración con herramientas de CI y procesamiento automático. |
| **HTML** | `backend/bdd/reports/cucumber.html` | Reporte visual legible por humanos. Muestra los resultados de ejecución de forma amigable para revisión manual. Generado en la misma corrida que el JSON. |

**Archivado en Jenkins:** Ambos archivos se conservan como artefactos del build mediante `archiveArtifacts` en el stage 'Archivar reportes Cucumber' del Jenkinsfile. Están disponibles para descarga desde la interfaz de Jenkins.

**Publicación en Jenkins:** El reporte HTML se publica directamente en la interfaz de Jenkins mediante el plugin **HTML Publisher** en el stage 'Publicar reporte HTML', disponible como pestaña dedicada sin necesidad de descarga manual.

**Configuración utilizada en el Jenkinsfile:**

```groovy
stage('Publicar reporte HTML') {
    steps {
        publishHTML(target: [
            allowMissing: false,
            alwaysLinkToLastBuild: true,
            keepAll: true,
            reportDir: 'backend/bdd/reports',
            reportFiles: 'cucumber.html',
            reportName: 'Reporte HTML Cucumber'
        ])
    }
}
```

**Ubicación del archivo HTML:**
`backend/bdd/reports/cucumber.html`

**Resultado de las pruebas locales y en Jenkins:**
El reporte HTML se genera correctamente junto al JSON en cada ejecución de `npm run test:bdd`, con contenido válido y no vacío (aproximadamente 951 KB). La publicación en Jenkins mediante HTML Publisher se validó exitosamente mediante "Build Now", quedando disponible como pestaña dedicada en la página del build.

---

## 10. Diferencia entre prueba BDD, unitaria e integración

Estos tres tipos de pruebas tienen propósitos distintos y no son equivalentes:

| Tipo de prueba | Qué valida | Alcance | Ejemplo en este proyecto |
|----------------|------------|---------|--------------------------|
| **Prueba unitaria** | Una unidad aislada de código (función, método, clase) | Muy reducido, sin dependencias externas | Probar que una función de utilidad formatea correctamente una fecha. |
| **Prueba de integración** | La interacción entre varios componentes o módulos | Medio, puede incluir base de datos o servicios reales | Probar que el endpoint `/api/v1/health` responde correctamente cuando el servidor Express está iniciado. |
| **Prueba BDD** | El comportamiento del sistema desde la perspectiva del usuario, descrito en lenguaje natural | Alto, describe flujos completos de negocio | Probar que un moderador puede aprobar una denuncia y que esta cambia su estado a "Asignada". |

**No son equivalentes:** Una prueba unitaria no reemplaza a una prueba de integración, y ninguna de las dos reemplaza a una prueba BDD. Cada una detecta problemas en diferentes niveles del sistema y se complementan entre sí.

---

## 11. Glosario

| Término | Definición |
|---------|------------|
| BDD | Behavior Driven Development. Metodología que describe el comportamiento del sistema en lenguaje natural para colaboración entre equipos. |
| QA | Quality Assurance. Aseguramiento de la calidad del software mediante pruebas y procesos. |
| Gherkin | Lenguaje estructurado para escribir escenarios de prueba con palabras clave Given/When/Then. |
| Feature | Archivo `.feature` que describe una funcionalidad con uno o más escenarios. |
| Scenario | Caso de uso específico dentro de una característica. |
| Step Definition | Función de código que implementa la lógica de un paso de Gherkin. |
| Cucumber | Herramienta que ejecuta escenarios Gherkin en varios lenguajes, incluido JavaScript. |
| Pipeline | Secuencia de etapas automatizadas en Jenkins (checkout, build, test, deploy). |
| Jenkinsfile | Archivo que define el pipeline de Jenkins como código. |
| Checkout | Descarga del código fuente desde el repositorio de control de versiones. |
| npm ci | Instalación limpia y reproducible de dependencias usando `package-lock.json`. |
| Credential | Secreto almacenado de forma segura en Jenkins (ej. contraseña, API key, session secret). |
| CI | Continuous Integration. Práctica de integrar y probar cambios de código de forma automática y frecuente. |

---

## 12. Próximas actividades

### Completadas
- [x] Etapa 1: Configuración inicial de Cucumber con escenario de health check.
- [x] Etapa 2: Preparación de Jenkins con Jenkinsfile compatible con Windows 10.
- [x] Etapa 2.1: Diagnóstico de variables de entorno (`DATABASE_URL`, `SESSION_SECRET`).
- [x] Etapa 2.2: Solución de variables de entorno en Jenkinsfile y creación de esta bitácora.
- [x] Etapa 2.3: Publicación de reporte HTML mediante HTML Publisher en Jenkins.
- [x] Ejecutar "Build Now" en Jenkins y validar SUCCESS del pipeline.
- [x] Ejecutar "Build Now" en Jenkins y validar que HTML Publisher publique el reporte correctamente.
- [x] Ejecutar "Build Now" en Jenkins y validar que Vitest ejecute las pruebas del frontend correctamente.
- [x] Demostración controlada de fallo de una prueba BDD (cambio temporal de expectativa HTTP 200 a 404).
- [x] Restaurar y volver a ejecutar el escenario health esperando HTTP 200; confirmar que vuelve a pasar.
- [x] Etapa 2.4: Integración de las pruebas backend (node:test) en Jenkins con base de datos exclusiva `denuncias_jenkins_test`.
- [x] Ejecutar "Build Now" en Jenkins y validar que la etapa `Backend - node:test` ejecute las 12 suites (136 pruebas aprobadas, 0 fallos) con protección de base de datos.
- [x] Ejecutar "Build Now" en Jenkins y validar que Frontend Vitest (87 pruebas) y Cucumber (1 escenario, 7 steps) sigan pasando dentro del mismo pipeline (`Finished: SUCCESS`).

### Planificadas (pendientes de aprobación)
- [x] Integrar en Jenkins los cuatro escenarios BDD de negocio implementados localmente (Etapa 2 de la hoja de ruta reducida).
- [x] Verificar en Jenkins que los cinco escenarios BDD (health + 4 de negocio) sigan pasando tras la integración con `run-bdd.mjs`.
- [ ] Integrar en Jenkins los nueve escenarios BDD (health + 4 de negocio originales + 4 extendidos A–D), validando contra la base `denuncias_jenkins_test`.
- [ ] Verificar en Jenkins que los cuatro escenarios extendidos A–D pasen correctamente en el pipeline.
- [ ] Considerar Playwright para pruebas de navegador en una segunda iteración (Etapa 3 de la hoja de ruta reducida).
- [ ] Evaluar las vulnerabilidades reportadas por `npm ci`; no se ejecutó `npm audit fix`.

---

## 13. Experimento controlado "Hazlo fallar"

Se realizó una demostración educativa de fallo intencional en una prueba BDD para validar que el mecanismo de aserción detecta correctamente discrepancias entre el resultado esperado y el real.

**Escenario utilizado:** Check the health endpoint and receive ok status.

**Archivo Gherkin:** `backend/bdd/features/health.feature`.

**Archivo de implementación:** `backend/bdd/step-definitions/health.steps.js`.

**Valor esperado original:** HTTP 200.

**Valor esperado modificado temporalmente:** HTTP 404.

**Respuesta real del servidor:** HTTP 200 (sin cambios en el servidor).

**Resultado observado:**
```
200 !== 404
1 scenario (1 failed)
7 steps (4 passed, 2 skipped, 1 failed)
```

**Mecanismo de detección:** La prueba falló mediante `assert.equal(response.status, statusCode)` en el step definition, comparando `response.status` (200, valor real del servidor) contra `statusCode` (404, valor esperado modificado en el escenario Gherkin).

**Conclusión del experimento:** La prueba BDD detectó correctamente la discrepancia. El servidor no fue modificado; el cambio se realizó únicamente en la expectativa del escenario Gherkin.

**Aprendizaje:** Este experimento confirma que una prueba BDD actúa como un contrato ejecutable: si la expectativa definida en el archivo `.feature` no coincide con el comportamiento real del sistema, la prueba falla de forma visible y determinista. Esto valida que Cucumber está funcionando correctamente como herramienta de verificación de comportamiento.

**Restauración del escenario:** Completada. El escenario `health.feature` fue restaurado a `Then the response code is 200`. La ejecución posterior de Cucumber devolvió:

```
1 scenario (1 passed)
7 steps (7 passed)
```

Esto confirma que, una vez restaurada la expectativa original (HTTP 200), el escenario vuelve a pasar correctamente, validando que el servidor mantiene su comportamiento real y que el mecanismo de aserción de Cucumber funciona en ambos sentidos (detecta fallos cuando hay discrepancia y pasa cuando hay coincidencia).

---

## 14. Estado de avance de las cinco fases del proyecto

**FASE 1. Diagnóstico y preparación:**
- Revisión de los fallos de pruebas existentes: realizada en auditorías anteriores.
- Verificación de scripts npm: realizada.
- Revisión de configuración Git: realizada.
- Preparación de una base de datos exclusiva para testing: completada (`denuncias_test` para ejecución local y `denuncias_jenkins_test` para Jenkins).
**Estado general: completada.**

**FASE 2. BDD con Cucumber:**
- Instalación de Cucumber para JavaScript: completada.
- Creación de archivos `.feature`: completada para el escenario inicial.
- Implementación de Step Definitions: completada para el escenario inicial.
- Ejecución y verificación: completada, incluyendo ejecución exitosa y fallo intencional local.
**Estado general: implementación inicial completada.** Aclarar que solo existe un escenario funcional y que falta ampliar la cobertura BDD.

**FASE 3. Automatización con Playwright:**
- Navegación automatizada: pendiente.
- Simulación de acciones de ciudadano: pendiente.
- Simulación de acciones de moderador: pendiente.
- Verificación de resultados en la interfaz: pendiente.
**Estado general: pendiente.** Playwright todavía no está implementado.

**FASE 4. Integración con Jenkins:**
- Jenkinsfile creado: completado.
- Repositorio GitHub configurado: completado.
- Instalación automática de dependencias backend: completada.
- Ejecución automatizada de BDD: completada.
- Ejecución automatizada de pruebas frontend (Vitest): completada.
- Ejecución automatizada de pruebas generales de backend (node:test): completada (etapa `Backend - node:test`, 136 pruebas aprobadas, 0 fallos, validación real con `Finished: SUCCESS`).
**Estado general: completada.**

**FASE 5. Reportes y presentación:**
- Reporte JSON de Cucumber: generado.
- Archivado del JSON en Jenkins: completado.
- Reporte HTML de Cucumber: generado.
- Publicación del reporte HTML en Jenkins mediante HTML Publisher: completado.
- Demostración local de ejecución exitosa y fallida: realizada.
- Evidencias y preparación para presentación: parcial.

---

## 15. Primera demostración esperada - elementos verificados

1. **GitHub entrega el código a Jenkins:** completado.
2. **Jenkins inicia el pipeline:** completado.
3. **Cucumber ejecuta escenarios Gherkin:** completado.
4. **Se observan resultados exitosos y fallidos:** demostrado localmente (ejecución exitosa con SUCCESS y fallo intencional con HTTP 404).
5. **Reporte HTML consultable desde Jenkins:** completado (publicado mediante HTML Publisher).

---

## 16. Hoja de ruta priorizada

**Prioridad 1:**
- Restaurar y volver a ejecutar el escenario health esperando HTTP 200.
- Confirmar que vuelve a pasar.
- Documentar el experimento completo.

**Prioridad 2:**
- Inspeccionar rutas y autenticación reales del backend.
- Diseñar uno o dos escenarios BDD adicionales de bajo riesgo.
- No inventar endpoints ni utilizar datos de producción.

**Prioridad 3:** [COMPLETADA]
- Generar un reporte HTML de Cucumber: completado.
- Publicarlo como artefacto consultable en Jenkins: completado (publicado mediante HTML Publisher y validado mediante "Build Now").

**Prioridad 4:**
- Evaluar la incorporación de Playwright para automatizar la interfaz.

**Prioridad 5:** [COMPLETADA]
- Evaluar la ejecución de pruebas generales de backend y frontend en Jenkins, teniendo en cuenta los fallos y limitaciones ya identificados: completado.
- La evaluación concluded en la etapa `Backend - node:test` del pipeline, con ejecución secuencial, base de datos exclusiva `denuncias_jenkins_test` y protección mediante `db-guard.js`.
- Validación real: 136 pruebas backend aprobadas, 87 pruebas frontend aprobadas y 1 escenario BDD (7 steps) aprobado, con `Finished: SUCCESS` en las siete etapas.

---
## 17. Pruebas automatizadas del backend (node:test)

### Hito alcanzado
Se ejecutaron satisfactoriamente las 12 suites de pruebas de integración del backend (`node:test`) contra la base de datos exclusiva `denuncias_test`, con protección de base de datos implementada.

### Base de datos de pruebas
- Nombre: `denuncias_test` (base exclusiva, distinta de la base de desarrollo `prueba`).
- Extensiones habilitadas: `postgis` y `pgcrypto`.
- Usuario: `denuncias_test` (no superusuario, sin permisos para crear bases de datos).

### Protección de base de datos
- Archivo nuevo: `backend/tests/helpers/db-guard.js`.
- Valida antes de cualquier escritura: nombre exacto de la base de datos, usuario conectado, que no sea superusuario, y que las extensiones `postgis` y `pgcrypto` estén habilitadas.
- Consulta solo de lectura (`SELECT`); no puede modificar la base de datos.
- Integración en las 12 suites:
  - 9 suites vía `createTestHarness` en `backend/tests/helpers/fixtures.js` (guardia en `start()` antes de `createApp`).
  - `backend/tests/database.test.js`: guardia en `before()`.
  - `backend/tests/health.test.js`: guardia en `before()` antes de `createApp`.
  - `backend/tests/config.test.js`: no conecta a PostgreSQL, no requiere guardia.
- `backend/src/config/env.js`: en modo `NODE_ENV=testing` no carga `.env` ni usa `DATABASE_URL`; exige `DATABASE_URL_TEST` como única fuente de conexión.

### Lanzador de pruebas
- Archivo nuevo: `backend/scripts/run-tests.mjs`.
- Fija `NODE_ENV=testing` antes de importar cualquier módulo del backend.
- Exige `DATABASE_URL_TEST` (sin fallback silencioso a `DATABASE_URL` ni a `.env`).
- Enumera los 12 archivos de pruebas en lugar de confiar en un glob de shell.
- Ejecuta `node --test --test-concurrency=1` (secuencial).
- Propaga el código de salida del proceso hijo.
- Permite argumentos adicionales mediante `npm test -- <argumentos>`.

### Scripts actualizados (`backend/package.json`)
- `test`: `node scripts/run-tests.mjs`
- `test:coverage`: `c8 ... node scripts/run-tests.mjs`

### Resultado comprobado (ejecución local contra `denuncias_test`)
- 12 suites ejecutadas, 35 suites totales reportadas por node:test.
- 136 pruebas aprobadas, 0 fallidas.
- Tiempo aproximado: 10,35 segundos.
- Cobertura con c8:
  - Statements: 90,36 %
  - Branches: 83,49 %
  - Functions: 89,65 %
  - Lines: 90,36 %
- Reportes de cobertura generados en formatos text, lcov y HTML.

### Integración en Jenkins (validada)
- Etapa nueva `Backend - node:test` en el `Jenkinsfile`, ubicada después de `Instalar dependencias Backend`.
- Comando ejecutado en Jenkins: `npm test` (el lanzador `scripts/run-tests.mjs` aplica `--test-concurrency=1` internamente).
- Credenciales inyectadas por Jenkins: `jenkins-database-url-test` → `DATABASE_URL_TEST`; `jenkins-session-secret` → `SESSION_SECRET`.
- Variables de seguridad fijadas en la etapa: `TEST_DB_ALLOWED_DATABASES=denuncias_jenkins_test` y `TEST_DB_ALLOWED_USER=denuncias_jenkins_test`.
- Base de datos utilizada en Jenkins: `denuncias_jenkins_test`, exclusiva de CI y separada de `denuncias_test` (local) y de la base de desarrollo `prueba`.
- La etapa Cucumber se migró de `DATABASE_URL` hardcodeado a `DATABASE_URL_TEST`, usando las mismas credenciales y variables de seguridad.
- Commit publicado en GitHub: `d282dab3b53ce3503c146e2cf1a56c20645b4be5` — "Integrar pruebas backend y protección de BD en Jenkins".
- Resultado real en Jenkins: 136 pruebas aprobadas, 0 fallidas, 0 canceladas, 0 omitidas, 35 suites, aproximadamente 13,44 segundos.

### Pendientes
- Escenarios adicionales de Cucumber: implementados localmente (4 escenarios de negocio), pendiente de verificación en Jenkins.
- Playwright para pruebas de navegador: pendiente.
- Vulnerabilidades reportadas por `npm ci` (5 moderadas y 2 altas en backend, 1 alta en frontend): pendientes de evaluación; no se ejecutó `npm audit fix`.

---

## 18. Validación de la integración completa de pruebas en Jenkins

Se validó por primera vez en Jenkins la ejecución conjunta de las tres suites de pruebas del proyecto — backend (`node:test`), frontend (Vitest) y BDD (Cucumber) — junto con las etapas de archivado y publicación de reportes.

**Commit validado:**

| Campo | Valor |
|-------|-------|
| Commit | `d282dab3b53ce3503c146e2cf1a56c20645b4be5` |
| Mensaje | `Integrar pruebas backend y protección de BD en Jenkins` |
| Repositorio | GitHub público: https://github.com/rodrigsan/Sistema-de-denuncias-urbanas |
| Resultado final | `Finished: SUCCESS` |
| Número de build | No verificado; por esa razón no se consigna en esta bitácora |

**Detalle por etapa:**

| # | Etapa | Resultado real |
|---|-------|----------------|
| 1 | Checkout | Jenkins descargó exactamente el commit indicado desde GitHub. |
| 2 | Instalar dependencias Backend | `npm ci` completado. 313 paquetes instalados. Se reportaron 7 vulnerabilidades: 5 moderadas y 2 altas. |
| 3 | Backend - node:test | 136 pruebas aprobadas, 35 suites, 0 fallos, 0 canceladas, 0 omitidas. Duración aproximada: 13,44 segundos. |
| 4 | Frontend - Vitest | 14 archivos de prueba y 87 pruebas aprobadas, 0 fallos. Duración aproximada: 16,25 segundos. |
| 5 | Ejecutar pruebas BDD Cucumber | 1 escenario aprobado, 7 steps aprobados, 0 fallos. |
| 6 | Archivar reportes Cucumber | Etapa ejecutada correctamente. |
| 7 | Publicar reporte HTML | HTML Publisher ejecutado correctamente; reporte publicado en Jenkins. |

**Detalle de la etapa `Backend - node:test`:**
- Comando ejecutado: `npm test` dentro de `backend/`, que invoca el lanzador `scripts/run-tests.mjs`.
- El lanzador fijó `NODE_ENV=testing`, generó un `SESSION_SECRET` efímero en caso de no estar definido y ejecutó `node --test --test-concurrency=1`.
- Jenkins inyectó `DATABASE_URL_TEST` desde la credencial `jenkins-database-url-test` y `SESSION_SECRET` desde la credencial `jenkins-session-secret`.
- La etapa fijó `TEST_DB_ALLOWED_DATABASES=denuncias_jenkins_test` y `TEST_DB_ALLOWED_USER=denuncias_jenkins_test`, de modo que el guardia `db-guard.js` solo admite esa base y ese usuario.
- La base de datos efectiva fue `denuncias_jenkins_test`, exclusiva de Jenkins y separada de `denuncias_test` (local) y de la base de desarrollo `prueba`.

**Detalle de la etapa `Frontend - Vitest`:**
- Comando ejecutado: `npm test -- --reporter=verbose` dentro de `frontend/`.
- Resultado: 14 archivos de prueba, 87 pruebas aprobadas, 0 fallos. Duración aproximada: 16,25 segundos.
- Durante la instalación se reportó 1 vulnerabilidad alta.

**Detalle de la etapa `Ejecutar pruebas BDD Cucumber`:**
- La etapa se migró del `DATABASE_URL` hardcodeado a `DATABASE_URL_TEST`, usando las mismas credenciales y variables de seguridad que la etapa de backend.
- Resultado: 1 escenario aprobado, 7 steps aprobados, 0 fallos.

**Observaciones del build:**
- Aparecieron advertencias de React `act(...)` en algunas pruebas de Vitest; no provocaron fallos y no constituyen errores del pipeline.
- Cucumber cambió automáticamente el formateador de `progress-bar` a `progress` porque Jenkins no dispone de terminal interactiva; es un comportamiento esperado en entornos de CI.
- No se ejecutó `npm audit fix`; las vulnerabilidades reportadas por `npm ci` quedan pendientes de evaluación.
- No se registró el número de build ni la fecha exacta de esta ejecución.

**Conclusión:** La integración de pruebas backend (node:test) en Jenkins quedó validada satisfactoriamente dentro del pipeline completo, junto con Vitest y Cucumber, con `Finished: SUCCESS` en las siete etapas del pipeline.

---

## 19. Cierre de Etapa 1 de la hoja de ruta reducida — BDD Backend

### Implementación local (29 de noviembre de 2026)

**Archivos creados:**
- `backend/scripts/run-bdd.mjs` — Lanzador seguro de pruebas BDD en modo testing. Fija `NODE_ENV=testing`, exige `DATABASE_URL_TEST`, genera `SESSION_SECRET` efímero y ejecuta Cucumber mediante `bin/cucumber.js`.
- `backend/bdd/features/business.feature` — Cuatro escenarios de negocio para ciudadanos y moderadores con el tag `@business`.
- `backend/bdd/step-definitions/business.steps.js` — Step definitions que consumen la API mediante `fetch` real, con parameter type personalizado `name` registrado mediante `defineParameterType`.

**Archivos modificados:**
- `backend/package.json` — Script `test:bdd` apunta a `node scripts/run-bdd.mjs`.

**Escenarios implementados:**
1. Ciudadano sin alias no puede registrar una denuncia (409 `ALIAS_REQUIRED`).
2. Ciudadano con alias registra una denuncia válida en gracia (201 `GRACE_PERIOD`, `publicCode` con patrón `DEN-XXXXXXXX`, gracia 180s `RUNNING`).
3. Ciudadano solo ve sus propias denuncias en Mis Denuncias (200, lista filtrada por propietario).
4. Usuario sin rol de moderación no puede aprobar denuncias (403 `FORBIDDEN`).

**Ejecución local confirmada:**
- Comando: `npm run test:bdd` desde `backend/`.
- Fecha: 29 de noviembre de 2026.
- Resultado: 5 escenarios aprobados, 19 pasos aprobados, 1 hook aprobado.
- Advertencias `Undefined parameter type`: cero (corregidas mediante `defineParameterType`).
- Tiempo aproximado: 0,415 segundos.
- Reporte JSON generado: `backend/bdd/reports/cucumber.json` (9.239 bytes).
- Reporte HTML generado: `backend/bdd/reports/cucumber.html` (974.018 bytes).
- Fecha de modificación de reportes: 29/11/2026 a las 15:42:26.

**Alcance y limitaciones:**
- Estos resultados se ejecutaron localmente y posteriormente se verificaron en Jenkins (Build #14, commit `2465294b96ce43f67502c715e1b41d4fea3e1bbc`).
- Los cuatro escenarios nuevos se ejecutaron en Jenkins como parte del pipeline completo de siete etapas.
- El pipeline Jenkins conserva su resultado exitoso (`Finished: SUCCESS`) con la ampliación de escenarios BDD.
- Playwright no está implementado; queda pendiente como Etapa 3.
- No se modificaron las 136 pruebas backend ni las 87 pruebas frontend.
- No se modificó Jenkinsfile ni se introdujeron bypasses de autenticación.

### Estado de la hoja de ruta reducida
- Etapa 1 (BDD Backend): completada localmente.
- Etapa 2 (Integración en Jenkins de los nuevos escenarios BDD): pendiente de nueva verificación.
- Etapa 3 (Playwright E2E): pendiente.
- Etapa 4 (Integración de Playwright en Jenkins): pendiente de nueva verificación.


## 20. Validación del Build #14 — Integración de escenarios BDD de negocio

Se validó en Jenkins la ejecución conjunta de las tres suites de pruebas del proyecto — backend (node:test), frontend (Vitest) y BDD (Cucumber) — junto con las etapas de archivado y publicación de reportes, usando el commit `2465294b96ce43f67502c715e1b41d4fea3e1bbc`.

**Commit validado:**

| Campo | Valor |
|-------|-------|
| Commit | `2465294b96ce43f67502c715e1b41d4fea3e1bbc` |
| Mensaje | `Ampliar escenarios BDD de negocio y preparar ejecución segura` |
| Repositorio | GitHub público: https://github.com/rodrigsan/Sistema-de-denuncias-urbanas |
| Resultado final | `Finished: SUCCESS` |
| Número de build | 14 |

**Detalle por etapa:**

| # | Etapa | Resultado real |
|---|-------|----------------|
| 1 | Checkout | Jenkins descargó exactamente el commit `2465294` desde GitHub. |
| 2 | Instalar dependencias Backend | `npm ci` completado en `backend/`. |
| 3 | Backend - node:test | 136 pruebas aprobadas, 0 fallos. |
| 4 | Frontend - Vitest | 14 archivos de prueba y 87 pruebas aprobadas, 0 fallos. |
| 5 | Ejecutar pruebas BDD Cucumber | 5 escenarios aprobados, 19 steps aprobados, 0 fallos. |
| 6 | Archivar reportes Cucumber | Etapa ejecutada correctamente. |
| 7 | Publicar reporte HTML | HTML Publisher ejecutado correctamente; reporte publicado en Jenkins. |

**Escenarios BDD ejecutados en Jenkins:**

| Escenario | Resultado | Endpoints verificados |
|-----------|-----------|----------------------|
| Check the health endpoint | Aprobado (200) | `GET /api/v1/health` |
| Ciudadano sin alias no puede registrar una denuncia | Aprobado (409 `ALIAS_REQUIRED`) | `POST /api/v1/complaints` |
| Ciudadano con alias registra una denuncia válida en gracia | Aprobado (201 `GRACE_PERIOD`) | `POST /api/v1/complaints` |
| Ciudadano solo ve sus propias denuncias en Mis Denuncias | Aprobado (200) | `POST /api/v1/complaints`, `GET /api/v1/citizens/complaints` |
| Usuario sin rol de moderación no puede aprobar denuncias | Aprobado (403 `FORBIDDEN`) | `POST /api/v1/complaints`, `POST /api/v1/moderation/complaints/:id/approve` |

**Advertencias no bloqueantes observadas:**
- Advertencias de React `act(...)` en algunas pruebas de Vitest; no provocaron fallos y no constituyen errores del pipeline.
- No se ejecutó `npm audit fix`; las vulnerabilidades reportadas por `npm ci` quedan pendientes de evaluación.

**Conclusión:** La integración de los nuevos escenarios BDD de negocio en Jenkins quedó validada satisfactoriamente. Los cinco escenarios (health + 4 de negocio) se ejecutaron correctamente contra la base `denuncias_jenkins_test`, con `Finished: SUCCESS` en las siete etapas del pipeline.

---

## Regla de mantenimiento

Esta bitácora (`docs/QA-BDD-JENKINS.md`) es el documento oficial de la automatización de calidad. Cada cambio relevante en Cucumber, escenarios BDD, step definitions, Jenkinsfile, configuración de Jenkins, reportes o dependencias de testing debe registrarse aquí en la misma etapa del cambio, incluyendo: fecha, etapa, descripción, motivo técnico, archivos afectados, pruebas ejecutadas, resultado real y problemas pendientes. No se registrarán secretos, contraseñas ni tokens.

---

**Estado actual:** Etapa 2.4 completada. Jenkins validó por primera vez la integración completa de pruebas con `Finished: SUCCESS` en las siete etapas del pipeline, usando el commit `d282dab3b53ce3503c146e2cf1a56c20645b4be5` ("Integrar pruebas backend y protección de BD en Jenkins"), publicado en GitHub. La nueva etapa `Backend - node:test` ejecutó `npm test` mediante el lanzador `scripts/run-tests.mjs` contra la base exclusiva `denuncias_jenkins_test`, inyectando `DATABASE_URL_TEST` y `SESSION_SECRET` desde credenciales y restringiendo el guardia de BD con `TEST_DB_ALLOWED_DATABASES` y `TEST_DB_ALLOWED_USER`: 136 pruebas aprobadas, 0 fallidas, 0 canceladas, 0 omitidas, 35 suites, aproximadamente 13,44 segundos. Frontend Vitest: 14 archivos y 87 pruebas aprobadas, 0 fallos, aproximadamente 16,25 segundos. Cucumber: 1 escenario y 7 steps aprobados. Archivado de reportes y publicación del reporte HTML mediante HTML Publisher ejecutados correctamente. Etapa 1 de la hoja de ruta reducida (BDD Backend) completada localmente el 29/11/2026: 5 escenarios aprobados, 19 pasos aprobados, 0 advertencias de `Undefined parameter type`. Se mantienen como pendientes la integración en Jenkins de los nuevos escenarios BDD, la evaluación de Playwright E2E y la evaluación de las vulnerabilidades reportadas por `npm ci` (5 moderadas y 2 altas en backend, 1 alta en frontend), sin haber ejecutado `npm audit fix`.

Pruebas automatizadas del backend (node:test): 12 suites de integración con protección de base de datos mediante `db-guard.js` y lanzador `run-tests.mjs` (ejecución secuencial `--test-concurrency=1`). Integración en Jenkins: completada y validada (`Finished: SUCCESS`). Cobertura con c8 medida en la ejecución local previa: statements 90,36 %, branches 83,49 %, functions 89,65 %, lines 90,36 %. Reportes de cobertura generados en formatos text, lcov y HTML. Escenarios adicionales de Cucumber: implementados localmente, pendiente de verificación en Jenkins. Playwright: infraestructura experimental creada pero sin validación funcional.

---

## 21. Estado final de la etapa QA — Cierre de Build #14

### 1. Jenkins Build #14

| Métrica | Valor |
|---------|-------|
| Estado | **SUCCESS** (`Finished: SUCCESS`) |
| Build | #14 |
| Commit | `2465294b96ce43f67502c715e1b41d4fea3e1bbc` |
| Backend (node:test) | 136/136 pruebas pasadas, 35 suites |
| Frontend (Vitest) | 87/87 pruebas pasadas, 14 archivos |
| Cucumber (BDD) | 5 escenarios, 19 pasos, todo pasado |
| Reportes | JSON archivado, HTML publicado |

**Detalles del pipeline:**
1. Checkout: descargó commit `2465294b...` desde GitHub
2. Instalar dependencias Backend: `npm ci` completado
3. Backend - node:test: 136 pruebas aprobadas (~13.44s)
4. Frontend - Vitest: 87 pruebas aprobadas (~16.25s)
5. BDD Cucumber: 5 escenarios, 19 steps, 0 fallos
6. Archivar reportes: backend/bdd/reports/cucumber.json y cucumber.html archivados
7. Publicar reporte HTML: HTML Publisher ejecutado correctamente

### 2. Estado de Playwright E2E

**Infraestructura creada (sin validar funcionalmente):**

| Componente | Estado | Comentario |
|------------|--------|------------|
| `e2e/package.json` | ✅ Creado | Dependencias Playwright definidas |
| `e2e/playwright.config.js` | ✅ Creado | Configuración básica |
| `e2e/support/e2e-db.js` | ✅ Implementado | Pool independiente para `E2E_DATABASE_URL` |
| `e2e/support/e2e-config.js` | ✅ Implementado | Sobrescribe `DATABASE_URL` con `E2E_DATABASE_URL` |
| `e2e/support/e2e-server.js` | ✅ Implementado | Servidor Express dedicado para E2E |
| `e2e/support/db-guard.js` | ✅ Implementado | Guardia contra escritura en bases no autorizadas |
| Tests Playwright escritos | ❌ Pendiente | No hay archivos `.spec.js` ni features E2E |
| Base de datos `denuncias_e2e` | ❌ Pendiente | No existe ni se ha validado |
| Integración Jenkins | ❌ Pendiente | No hay etapas Playwright en el Jenkinsfile |

**Cambios de backend para Playwright (pendientes de validación):**

| Archivo | Cambio aplicado | Estado |
|---------|-----------------|--------|
| `backend/src/config/env.js` | Lógica para `E2E_MODE`, selección `E2E_DATABASE_URL`, rechazo `DATABASE_URL_TEST` | ✅ Implementado |
| `backend/src/controllers/auth.controller.js` | Recibe `db` por inyección (no importa pool global) | ✅ Implementado |
| `backend/src/routes/auth.routes.js` | Pasa `db` a `createAuthController` | ✅ Implementado |
| `backend/src/app.js` | Pasa `db` a `createAuthRouter` | ✅ Implementado |

**Riesgos identificados:**

1. **e2e/ sin rastrear de Git:** El directorio completo no está versionado. Al incluirse accidentalmente, podría propagarse código no validado.
2. **Sin pruebas ejecutadas:** La infraestructura está preparada pero no se ha verificado funcionamiento real.
3. **Base de datos E2E inexistente:** `denuncias_e2e` no ha sido creada ni probada.

### 3. Estado de Git (post-actualización)

| Archivo/Directorio | Estado Git | Comentario |
|-------------------|------------|------------|
| `backend/src/config/env.js` | Modificado | ✅ Parte del aislamiento E2E |
| `backend/src/app.js` | Modificado | ✅ Inyección de db |
| `backend/src/routes/auth.routes.js` | Modificado | ✅ Paso de db |
| `backend/src/controllers/auth.controller.js` | Modificado | ✅ Inyección db |
| `backend/bdd/reports/cucumber.json` | Modificado | Reporte Build #14 |
| `e2e/` | **Sin rastrear** | Infraestructura no validada, excluir de commits |
| Archivos temporales (`_test_env*`) | Sin rastrear | Productos de auditoría, excluir |

### 4. Qué se queda fuera de los resultados validados

**Playwright queda EXPRESALEMENTE fuera de los resultados validados por Build #14.** La hoja de ruta original menciona Playwright como Etapa 3, pendiente:

> - [ ] Considerar Playwright para pruebas de navegador en una segunda iteración (Etapa 3 de la hoja de ruta reducida).

**Los siguientes elementos permanecen en estado experimental:**
- Scripts en `e2e/`
- Configuración E2E (`e2e-config.js`, `e2e-server.js`, `e2e-db.js`, `db-guard.js`)
- Infraestructura Playwright (`package.json`, `playwright.config.js`)

### 5. Próximos pasos documentados

| Próxima actividad | Prioridad | Estado |
|-------------------|-----------|--------|
| Validar ejecución funcional de Playwright | 🔴 Alta | Pendiente |
| Crear base de datos `denuncias_e2e` | 🔴 Alta | Pendiente |
| Escribir tests E2E para ciudadanos | 🟡 Media | Pendiente |
| Escribir tests E2E para moderadores | 🟡 Media | Pendiente |
| Integrar Playwright en Jenkins | 🟢 Baja | Pendiente |
| Ejecutar `npm audit fix` | 🟢 Baja | Pendiente |

**Conclusión:** La validación oficial alcanzada corresponde a backend, frontend y BDD en Jenkins Build #14. Playwright queda como infraestructura experimental pendiente de una futura etapa de validación.

---

## 22. Validación local de escenarios BDD extendidos (9 escenarios, 31 pasos)

### Implementación local

**Archivo creado:**
- `backend/bdd/features/business-extended.feature` — Cuatro escenarios adicionales de negocio con el tag `@business`.

**Archivo modificado:**
- `backend/bdd/step-definitions/business.steps.js` — Se añadieron las importaciones y pasos necesarios para los escenarios extendidos. Se corrigió la importación de `createFormalizedComplaint` para utilizar `harness.createFormalizedComplaint()` y se registró el ParameterType `otro` para eliminar la advertencia de Cucumber.

**Escenarios implementados:**
1. Ciudadano no puede consultar la denuncia de otro ciudadano por identificador (`GET /api/v1/complaints/:id`, 404 `COMPLAINT_NOT_FOUND`).
2. Ciudadano puede pausar y reanudar el período de gracia de edición (`PUT .../edit-session/start` → `PAUSED_FOR_EDIT`; `POST .../edit-session/cancel` → `RUNNING`).
3. Moderador aprueba una denuncia formalizada y le asigna una unidad municipal activa (`POST /api/v1/moderation/complaints/:id/approve`, 200 `ASSIGNED`).
4. Moderador rechaza una denuncia y el ciudadano consulta el motivo del rechazo (`POST /api/v1/moderation/complaints/:id/reject`, 200 `REJECTED`; `GET /api/v1/citizens/complaints` con `rejectionReason`).

### Validación local

| Métrica | Valor |
|---|---|
| Comando ejecutado | `npm run test:bdd` desde `backend/` |
| Escenarios ejecutados | 9 (health + 4 de negocio originales + 4 extendidos) |
| Pasos ejecutados | 31 |
| Hooks ejecutados | 1 |
| Advertencias | 0 |
| Código de salida | 0 |
| Duración aproximada | 0,308 segundos |
| Reporte JSON | `backend/bdd/reports/cucumber.json` |
| Reporte HTML | `backend/bdd/reports/cucumber.html` |

**Base de datos utilizada:** `denuncias_test` (local), usuario `denuncias_test`, mediante la variable de entorno `DATABASE_URL_TEST` configurada temporalmente en la sesión de PowerShell y eliminada tras la ejecución.

### Diferenciación con Jenkins Build #14

| Aspecto | Validación local (esta sección) | Jenkins Build #14 (Sección 20) |
|---|---|---|
| Escenarios | 9 | 5 |
| Pasos | 31 | 19 |
| Escenarios extendidos A–D | Incluidos | No incluidos |
| Estado Jenkins | Pendiente de ejecución | `Finished: SUCCESS` |
| Commit asociado | Ninguno (ejecución local) | `2465294b96ce43f67502c715e1b41d4fea3e1bbc` |

### Pendiente

- Ejecutar nuevamente en Jenkins para validar los 9 escenarios extendidos contra la base `denuncias_jenkins_test`.
