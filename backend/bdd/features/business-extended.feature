Feature: Negocio extendido de denuncias ciudadanas
  Como parte del equipo de QA
  Quiero validar reglas de negocio adicionales por HTTP real
  Para ampliar la cobertura funcional de caja negra sin duplicar escenarios existentes

  # ----------------------------------------------------------------
  # A. Ciudadano no puede consultar la denuncia de otro ciudadano
  # ----------------------------------------------------------------

  @business
  Scenario: Ciudadano no puede consultar la denuncia de otro ciudadano
    Dado un servidor API en ejecución
    Y dos ciudadanos autenticados con alias: "ciudadano A" y "ciudadano B"
    Cuando el ciudadano A registra una denuncia válida con título "Denuncia privada de A"
    Entonces la respuesta es 201
    Cuando el ciudadano A consulta su denuncia por identificador
    Entonces la respuesta es 200
    Y el cuerpo tiene estado "GRACE_PERIOD"
    Cuando el ciudadano B consulta la denuncia de ciudadano A por identificador
    Entonces la respuesta es 404
    Y el cuerpo tiene código de error "COMPLAINT_NOT_FOUND"

  # ----------------------------------------------------------------
  # B. Ciudadano puede pausar y reanudar el período de gracia
  # ----------------------------------------------------------------

  @business
  Scenario: Ciudadano pausa y reanuda el período de gracia al editar su denuncia
    Dado un servidor API en ejecución
    Y un ciudadano autenticado con alias
    Cuando el ciudadano registra una denuncia válida con título "Denuncia para editar en gracia"
    Entonces la respuesta es 201
    Y el cuerpo tiene gracia con estado "RUNNING"
    Cuando el ciudadano inicia la sesión de edición de su denuncia
    Entonces la respuesta es 200
    Y el cuerpo tiene gracia con estado "PAUSED_FOR_EDIT"
    Cuando el ciudadano cancela la sesión de edición de su denuncia
    Entonces la respuesta es 200
    Y el cuerpo tiene gracia con estado "RUNNING"

  # ----------------------------------------------------------------
  # C. Moderador aprueba una denuncia formalizada y la asigna a una unidad
  # ----------------------------------------------------------------

  @business
  Scenario: Moderador aprueba una denuncia formalizada y la asigna a una unidad municipal
    Dado un servidor API en ejecución
    Y un ciudadano autenticado con alias
    Y un moderador autenticado
    Cuando el ciudadano registra y formaliza una denuncia válida con título "Denuncia para aprobación formalizada"
    Entonces la respuesta es 200
    Y el cuerpo tiene estado "PENDING_REVIEW"
    Cuando el moderador aprueba la denuncia con unidad activa
    Entonces la respuesta es 200
    Y el cuerpo tiene estado "ASSIGNED"
    Y el cuerpo tiene unidad asignada con código obtenido del endpoint público

  # ----------------------------------------------------------------
  # D. Moderador rechaza una denuncia y el ciudadano consulta el motivo
  # ----------------------------------------------------------------

  @business
  Scenario: Moderador rechaza una denuncia y el ciudadano consulta el motivo
    Dado un servidor API en ejecución
    Y un ciudadano autenticado con alias
    Y un moderador autenticado
    Cuando el ciudadano registra y formaliza una denuncia válida con título "Denuncia para rechazo con motivo"
    Entonces la respuesta es 200
    Y el cuerpo tiene estado "PENDING_REVIEW"
    Cuando el moderador rechaza la denuncia con motivo "Contenido duplicado"
    Entonces la respuesta es 200
    Y el cuerpo tiene estado "REJECTED"
    Cuando el ciudadano consulta sus denuncias
    Entonces la respuesta es 200
    Y el cuerpo tiene una lista de denuncias
    Y la denuncia rechazada tiene el motivo "Contenido duplicado"
