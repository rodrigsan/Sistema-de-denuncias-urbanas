Feature: Negocio de denuncias ciudadanas
  Como parte del equipo de QA
  Quiero validar las reglas de negocio de ciudadanos y moderadores
  Para asegurar que el comportamiento observable por HTTP sea correcto

  # ----------------------------------------------------------------
  # Ciudadano: registro de denuncia
  # ----------------------------------------------------------------

  @business
  Scenario: Ciudadano sin alias no puede registrar una denuncia
    Dado un servidor API en ejecución
    Y un ciudadano autenticado sin alias
    Cuando el ciudadano registra una denuncia válida con título "Bache en la avenida"
    Entonces la respuesta es 409
    Y el cuerpo tiene código de error "ALIAS_REQUIRED"

  @business
  Scenario: Ciudadano con alias registra una denuncia válida en gracia
    Dado un servidor API en ejecución
    Y un ciudadano autenticado con alias
    Cuando el ciudadano registra una denuncia válida con título "Bache en la avenida"
    Entonces la respuesta es 201
    Y el cuerpo tiene estado "GRACE_PERIOD"
    Y el cuerpo tiene código público con patrón "^DEN-[0-9A-HJKMNP-TV-Z]{8}$"
    Y el cuerpo tiene método de verificación de ubicación "MATCH"
    Y el cuerpo tiene gracia con segundos restantes 180 y estado "RUNNING"

  # ----------------------------------------------------------------
  # Ciudadano: Mis Denuncias (propiedad)
  # ----------------------------------------------------------------

  @business
  Scenario: Ciudadano solo ve sus propias denuncias en Mis Denuncias
    Dado un servidor API en ejecución
    Y dos ciudadanos autenticados con alias: "ciudadano A" y "ciudadano B"
    Cuando el ciudadano A registra una denuncia con título "Denuncia de A"
    Y el ciudadano B registra una denuncia con título "Denuncia de B"
    Y el ciudadano A consulta sus denuncias
    Entonces la respuesta es 200
    Y el cuerpo tiene una lista de denuncias
    Y la lista contiene exactamente una denuncia titulada "Denuncia de A"
    Y el ciudadano B consulta sus denuncias
    Entonces la respuesta es 200
    Y el cuerpo tiene una lista de denuncias
    Y la lista contiene exactamente una denuncia titulada "Denuncia de B"

  # ----------------------------------------------------------------
  # Moderador: RBAC de aprobación
  # ----------------------------------------------------------------

  @business
  Scenario: Usuario sin rol de moderación no puede aprobar denuncias
    Dado un servidor API en ejecución
    Y un ciudadano autenticado con alias
    Cuando el ciudadano registra una denuncia válida con título "Denuncia para aprobar"
    Cuando el ciudadano intenta aprobar su propia denuncia con unidad municipal inválida
    Entonces la respuesta es 403
    Y el cuerpo tiene código de error "FORBIDDEN"
