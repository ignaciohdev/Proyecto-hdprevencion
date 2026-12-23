# 📋 CATÁLOGO MAESTRO Y RADIOGRAFÍA REAL DE FUNCIONALIDADES — HD PREVENCIÓN

**Fecha de reescaneo y validación empírica:** 21 de diciembre de 2026  
**Alcance:** Escaneo completo línea por línea del monorepositorio (`backend/` Django 4.2 + DRF y `frontend/` Next.js 16 + React 19 + PWA) y ejecución completa de suites de compilación, tests automatizados y auditoría forense.  
**Propósito del documento:** Servir como **inventario maestro y objetivo de todo lo que hace realmente la plataforma web hoy** —distinguiendo con precisión quirúrgica lo que es 100% funcional en base de datos, lo que es híbrido y lo que está simulado o incompleto— para **evaluar y priorizar qué funcionalidades tienen mayor valor comercial y operativo**.

---

## 1. RESULTADO DE LA VALIDACIÓN TÉCNICA DE LA WEB

Antes de catalogar cada función, se validó empíricamente la salud técnica de extremo a extremo del sistema:

| Prueba de Validación | Comando Ejecutado | Resultado Real | Detalle Técnico |
| :--- | :--- | :--- | :--- |
| **Chequeo de Sistema Django** | `python manage.py check` | ✅ **APROBADO** | `0 issues` detectados en configuración y ORM. |
| **Integridad de Migraciones** | `python manage.py makemigrations --check --dry-run` | ✅ **APROBADO** | `No changes detected` (32 migraciones 100% sincronizadas con los 36 modelos). |
| **Suite Completa Backend (SST + Seguridad)** | `python manage.py test` | ✅ **90 / 90 TESTS OK** | Ejecutados en `101.6s` (`0` fallos, `0` errores). Valida multi-tenancy, matrices, accidentes, Ley Karin, MFA y Ley 21.719. |
| **Auditoría Forense Ley N° 21.719** | `python auditar_sistema.py` | ✅ **100% (7 / 7 SUITES)** | Ejecutada en `2.29s`. Verifica aislamiento tenant, AES-128-CBC+HMAC en reposo, retención legal 5 años, ARCO-POL, logs inmutables y cabeceras HTTP. |
| **Tipado Estático TypeScript** | `npx tsc --noEmit` | ✅ **APROBADO** | `0` errores de tipos en todo `frontend/src`. |
| **Build Productivo Next.js 16** | `npm run build` (Turbopack) | ✅ **40 / 40 RUTAS OK** | Compilación limpia en `4.7s` (33 rutas estáticas prerenderizadas + 7 rutas dinámicas SSR). |
| **Análisis Estático ESLint** | `npm run lint` | ⚠️ **216 OBSERVACIONES** | `168` errores de estilo y `48` warnings (uso de `any`, `<img>` nativos, `<a>` hacia `/` y `setState` en `useEffect`). No bloquea el build ni la ejecución. |

---

## 2. ARQUITECTURA DE ROLES, MULTI-TENANCY Y MODELO DE PLANES ACTUAL

### 2.1. Cómo funcionan realmente los Roles en el Código
Aunque comercialmente se habla de 4 perfiles, en código ([models.py](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/models.py) y [panel/page.tsx](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/page.tsx)) se determinan combinando `tipo_usuario` (`INDIVIDUAL` | `CORPORATIVO`), `cuenta_padre` y flags de Django:

1. **Cliente Individual (`/panel/cliente`)**: `tipo_usuario = "INDIVIDUAL"`, `cuenta_padre = None`, sin flags staff. Gestiona su propia cartera de empresas/faenas.
2. **Consultora / Cuenta Corporativa (`/panel/consultora`)**: `tipo_usuario = "CORPORATIVO"`, `cuenta_padre = None`. Puede tener hasta **4 subcuentas hijas** (`cuenta_padre = owner`, 5 asientos totales). **Aislamiento compartido real en Backend (`get_usuarios_grupo`)**: el titular y sus subcuentas ven y operan exactamente la misma cartera de empresas, centros, trabajadores, matrices, CPHS, EPP, accidentes, contratistas y denuncias Ley Karin, compartiendo la misma suscripción y cuota de descargas.
3. **Moderador (`/panel/admin-moderador`)**: `is_staff = True`, `is_superuser = False`. Tiene permisos globales de escritura sobre plantillas maestras, noticias, mensajes de contacto, plantillas de inspección, solicitudes de capacitación y gestión ARCO-POL.
4. **Superadmin (`/panel/superadmin`)**: `is_superuser = True`. Control total de Django Admin (`/sst-control-panel/` protegido con MFA obligatorio y rate-limit). *(Nota: en la API REST operativa SST, `get_queryset()` sigue filtrando por el propio grupo del usuario para no mezclar datos entre clientes por accidente).*

### 2.2. Qué hacen y qué NO hacen hoy los Planes de Suscripción
Existen 4 planes sembrados en base de datos ([seed.py](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/seed.py)):

| Plan (`codigo`) | Precio Mensual | Descargas / Semana | Asientos | Edición en Nube | Marca de Agua | Marca Blanca | Asesorías (`/panel/servicios`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Plan Básico** (`basico`) | \$0 CLP | 5 | 1 | ❌ No | Sí (Roja) | ❌ No | ❌ Bloqueado |
| **Plan Profesional** (`profesional`) | \$14.900 CLP | 20 | 1 | ✅ Sí | No | ❌ No | ✅ Desbloqueado |
| **Plan Expert** (`expert`) | \$34.900 CLP | 50 | 1 | ✅ Sí | No | ❌ No | ✅ Desbloqueado |
| **Plan Consultora** (`consultora`) | \$79.900 CLP | Ilimitadas (`999.999`) | 5 | ✅ Sí | No | ✅ Sí | ✅ Desbloqueado |

> **HALLAZGO ESTRATÉGICO CLAVE SOBRE MONETIZACIÓN ACTUAL:**
> 1. **Todos los módulos operativos SST del Dashboard están 100% abiertos gratis en el Plan Básico (\$0)**: Matriz Legal, Matriz MIPER 5x5, CPHS, EPP/RIOHS, Reportes de Riesgo, Inspecciones, Capacitaciones QR, Accidentes/DIAT, Contratistas, Canal Ley Karin y Clima UV **no tienen restricción por plan ni límite de empresas o trabajadores**. Hoy los planes de pago solo desbloquean: edición en la nube y cuota/marca de agua en `/documentos` (más marca blanca en actas impresas de capacitación/accidentes) y la vista `/panel/servicios`.
> 2. **No existe pasarela de pago conectada**: El botón *"Adquirir Plan"* llama a `POST /api/usuarios/cambiar-plan/`, que **activa instantáneamente y sin cobro cualquier plan** (incluido el Plan Consultora de \$79.900 CLP).

---

## 3. CATÁLOGO EXHAUSTIVO DE FUNCIONALIDADES (MÓDULO POR MÓDULO)

Leyenda de estado real verificada en código:
- 🟢 **100% Operativo (Real)**: Conectado de punta a punta entre Frontend, API REST y Base de Datos.
- 🟡 **Funcional con Limitaciones / Híbrido**: Funciona con BD real, pero incluye partes estáticas/mockeadas, alcances acotados o brechas puntuales.
- 🔴 **Maqueta / Simulado / Roto**: Interfaz estática hardcodeada, flujo sin persistencia real o ruta inexistente (`404` / `500`).

---

### PILAR 1: PORTAL PÚBLICO, CAPTACIÓN COMERCIAL Y BIBLIOTECA DOCUMENTAL

#### 1.1. Landing Page Comercial y Navegación Global
- **Archivos:** [`(public)/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/page.tsx), [`Header.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/components/Header.tsx), [`layout.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/layout.tsx)
- **Estado:** 🟢 **Operativo** *(con 2 enlaces desalineados)*
- **Qué hace actualmente:**
  - Hero comercial B2B con detección silenciosa de sesión (`GET /api/auth/session/`) que adapta los botones (*"Iniciar Sesión / Comenzar Gratis"* vs *"Ir a mi Panel"*).
  - Selector de **Modo Claro / Modo Oscuro** sin parpadeo inicial (script inline en `<head>` + `localStorage`).
  - Presentación de pilares normativos chilenos (D.S. N° 44, Ley Karin 21.643, Ley 16.744, D.S. 594, Ley 20.123), flujo explicativo de firma QR en terreno ("Cero Apps, Cero Papel"), vitrina comercial de "+370 Formatos" por industria y comparativa para Prevencionistas vs Empresas.
- **Limitaciones detectadas:**
  - En la Landing, dos enlaces del módulo DIAT/Investigaciones apuntan cuando hay sesión a `/panel/investigaciones` (ruta inexistente que da **404**; la ruta real es `/panel/accidentes`).
  - El botón *"Ver Módulo de Asistencia QR"* lleva a `/capacitaciones` (que es un cotizador comercial de cursos, no el módulo de firmas QR).

#### 1.2. Biblioteca Documental ("+370 Formatos") y Editor en la Nube
- **Archivos:** [`(public)/documentos/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/documentos/page.tsx), [`(public)/documentos/editar/[id]/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/documentos/editar/[id]/page.tsx), [`views.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/views.py#L540-L1007)
- **Estado:** 🟡 **Híbrido y Acotado**
- **Qué hace actualmente:**
  - **Control de acceso:** Aunque está en el menú público, **exige sesión iniciada** (si un visitante anónimo entra a `/documentos`, lo redirige inmediatamente a `/ingreso`).
  - **Catálogo y Filtros:** Lista plantillas desde `GET /api/plantillas-maestras/` (con fallback a 15 plantillas mock si la BD está vacía). Clasifica automáticamente por regex en **11 rubros**, **5 tipos de documento** y **3 formatos** (`XLSX`, `DOCX`, `PDF`), con buscador, vista Grid/Tabla y paginación de 12 ítems.
  - **Subida Admin:** Usuarios `is_staff`/`is_superuser` ven el botón *"Subir Plantilla (Admin)"* para cargar archivos fuente reales (`POST /api/plantillas-maestras/`).
  - **Vista Previa Protegida ("Ver Ejemplo"):** Modal con bloqueo de selección (`select-none`) y marca de agua diagonal `EJEMPLO` que parsea en el backend (`GET .../preview/`) las primeras 20x10 celdas de un `.xlsx` (`openpyxl`), extrae párrafos/tablas/imágenes XML de un `.docx` o incrusta un `.pdf`.
  - **Copias en la Nube ("Mis Copias"):** Usuarios con `edicion_nube = True` (planes de pago) pueden guardar hasta **5 documentos editables** en BD (`DocumentoUsuario`; al crear el 6°, el backend elimina automáticamente el más antiguo) y detecta si la plantilla maestra fue actualizada (`esta_desactualizado`).
  - **Editor Web (`/documentos/editar/[id]`) y Exportación Dinámica:**
    - Renderiza **4 esquemas fijos de formulario** según el título: **Matriz IPER** (tabla dinámica `P × S`), **Protocolo TMERT**, **Política SST** y **Plan de Emergencia** (usado por defecto para cualquier otro documento).
    - **Descarga Excel (`.xlsx`):** `GET .../descargar-excel/` genera en memoria con `openpyxl` una planilla de 7 columnas ("Matriz IPER") con colores de riesgo, descontando 1 descarga semanal e inyectando marca de agua/branding según el plan.
    - **Descarga Word (`.docx`):** `GET .../descargar-docx/` abre el `.docx` como ZIP y reemplaza 5 marcadores XML (`{{EMPRESA}}`, `{{REPRESENTANTE_LEGAL}}`, `{{DIA}}`, `{{MES}}`, `{{ANIO}}`), descontando 1 descarga semanal.
    - **Impresión / PDF:** Vía `window.print()`.
- **Limitaciones detectadas:**
  - Fricción comercial: un visitante sin cuenta no puede explorar el catálogo anunciado en la Landing.
  - El editor web no es un editor universal de 370 documentos distintos, sino 4 formularios fijos; el exportador `.xlsx` solo exporta la estructura de 7 columnas IPER y el exportador `.docx` solo reemplaza esos 5 placeholders fijos (además, sin escapar `&`/`<`/`>` en XML, por lo que una razón social con `&` puede corromper el `.docx`).
  - Si falla la creación en BD, redirige silenciosamente a un modo simulado `?mock=true`.

#### 1.3. Centro de Actualidad Normativa (Noticias y Blog Técnico)
- **Archivos:** [`(public)/noticias/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/noticias/page.tsx), `NoticiaViewSet`
- **Estado:** 🟡 **Híbrido (CRUD Real + Artículos Fijos + Newsletter Simulado)**
- **Qué hace actualmente:**
  - Combina artículos reales publicados en BD (`GET /api/noticias/`) con 6 artículos técnicos base embebidos en código (Ley Karin, D.S. 44, etc.).
  - Buscador en vivo, filtros por 4 categorías regulatorias, barra lateral con plazos legales clave y **Modo Lectura Inmersivo (Modal)** con citas legales y botón compartir.
  - **CRUD Editorial Real en UI:** Si el usuario logueado es `is_staff` o `is_superuser`, aparece en la misma página el botón `"+ Redactar Noticia"` y botones de editar/borrar contra `/api/noticias/`.
- **Limitaciones detectadas:**
  - El formulario lateral *"Boletín de Alertas Normativas (Suscribirme Gratis)"* es **100% simulado** (cambia un estado local en React sin enviar nada al backend).
  - El botón *"Copiar Enlace"* genera `?id=X`, pero la página no lee el parámetro `id` de la URL al abrirse.

#### 1.4. Cotizador Público de Capacitaciones In-Company
- **Archivos:** [`(public)/capacitaciones/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/capacitaciones/page.tsx), `SolicitudCapacitacionViewSet`
- **Estado:** 🟢 **100% Operativo** *(catálogo visual estático + captura real de leads en BD)*
- **Qué hace actualmente:**
  - Presenta 6 programas corporativos clave (Ley Karin, TMERT, Extintores, Altura/Espacios Confinados, ODI Art. 15 D.S. 44, CPHS D.S. 44) con preselección en 1 clic hacia el cotizador.
  - Registra leads B2B reales en `POST /api/solicitudes-capacitacion/` (Razón Social, RUT, contacto, modalidad Presencial/Online/Mixta, comuna/faena, dotación estimada, fecha tentativa y consentimiento explícito Ley 21.719).

#### 1.5. Formulario de Contacto Comercial y Solicitud de Asesorías Premium
- **Archivos:** [`(public)/contacto/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/contacto/page.tsx), [`(public)/servicios/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/servicios/page.tsx), [`panel/servicios/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/servicios/page.tsx)
- **Estado:** 🟢 **100% Operativo**
- **Qué hace actualmente:**
  - `/contacto`: Envía consultas reales a `POST /api/contacto/` con autocompletado si hay sesión y registro inmutable de consentimiento (`RegistroConsentimiento`).
  - `/servicios` (público) actúa como pantalla de paywall comercial redirigiendo a `/panel/servicios`.
  - `/panel/servicios` valida `isPaidPlan` (bloquea con candado a usuarios del Plan Básico); a suscriptores de pago les carga el catálogo `GET /api/servicios/` y permite solicitar asesoría en terreno registrando el requerimiento en `POST /api/contacto/`.

---

### PILAR 2: PARTICIPACIÓN EN TERRENO VÍA CÓDIGO QR (SIN LOGIN / SIN APPS)

Diseñado para que trabajadores en obra/faena interactúen desde su celular usando UUIDs públicos no enumerables y rate-limiting (`30 req/min`).

#### 2.1. Firma Móvil QR de Asistencia a Capacitaciones y Charlas
- **Archivos:** [`(public)/capacitaciones/firmar/[uid]/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/capacitaciones/firmar/%5Buid%5D/page.tsx), `RegistroCapacitacionViewSet`
- **Estado:** 🟢 **100% Operativo**
- **Qué hace actualmente:**
  - El trabajador escanea el QR proyectado/impreso por el relator (`uuid` de la charla).
  - Si la charla ya fue cerrada (`estado !== "PROGRAMADA"`), bloquea el acceso mostrando *"🔒 Charla Finalizada o Cerrada"*.
  - Si está abierta, muestra datos de la charla, pide `Nombre Completo` y `RUT`, y despliega un **lienzo táctil `<canvas>`** para firmar con el dedo.
  - El backend valida **RUT chileno (Módulo 11)**, impide que el mismo RUT firme dos veces la misma sesión, captura IP del teléfono + fecha/hora ISO y guarda el listado `asistentes` **cifrado con AES+HMAC (`EncryptedJSONField`)**. El panel del relator recibe las firmas en vivo cada 4 segundos.
- **Detalles menores:** El micro-aviso legal inferior aún menciona *"D.S. 40"* (derogado por D.S. 44), la validación de RUT ocurre al enviar al servidor (no mientras escribe), y **no funciona sin internet** (pese a lo que indica el texto promocional de la Landing).

#### 2.2. Buzón QR Dual: Sugerencias Anónimas y Canal de Denuncias Ley Karin
- **Archivos:** [`(public)/participacion/[uid]/buzon/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/participacion/%5Buid%5D/buzon/page.tsx), `SugerenciaConsultaPublicaCreateView`
- **Estado:** 🟡 **Lógica Backend 100% Real, pero con Bug de `API_URL` en Frontend**
- **Qué hace actualmente:**
  - Fija automáticamente la Empresa Mandante (`?empresa=ID`) para que un trabajador nunca vea otras empresas del prevencionista (`🔒 Contexto Fijo`) y carga sus centros de trabajo.
  - **Modo 1 — Sugerencias y Clima Laboral:** Anónimo por defecto (`Enviar de forma anónima = true`). Solo si el trabajador desmarca el anonimato pide nombre/contacto y exige consentimiento Ley 21.719. Crea `SugerenciaLaboral`.
  - **Modo 2 — Denuncia Formal Ley Karin (Ley N° 21.643):** Captura materia (`ACOSO_LABORAL`, `ACOSO_SEXUAL`, `VIOLENCIA_EXTERNA`), datos del denunciante (RUT validado Módulo 11 en backend, nombre, correo, teléfono), denunciado, relato circunstanciado y testigos/evidencias. Cifra los 9 campos sensibles en BD, calcula automáticamente los plazos fatales de **3 días hábiles DT** y **5 días hábiles Mutualidad**, graba auditoría inmutable `RECEPCION_PORTAL_PUBLICO` y entrega en pantalla el comprobante UUID.
- **Brechas detectadas:**
  1. **Bug crítico en construcción de `API_URL`:** Usa `process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api'` en vez de `getApiUrl()`. En producción (donde `NEXT_PUBLIC_API_URL` es el dominio sin `/api`) llamará a `/publico/...` omitiendo `/api` (**Error 404**), y en pruebas Wi-Fi locales desde un celular apuntará al `localhost` del teléfono fallando la conexión.
  2. No existe una pantalla pública para que el trabajador consulte posteriormente el estado de su denuncia Ley Karin con el código/UUID entregado.

#### 2.3. Reporte QR de Peligros, Actos y Condiciones Inseguras
- **Archivos:** [`(public)/participacion/[uid]/reportar/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/participacion/%5Buid%5D/reportar/page.tsx), `ReporteRiesgoPublicoCreateView`
- **Estado:** 🟡 **Backend Real, con Bug de `API_URL` y sin carga de foto en vista QR**
- **Qué hace actualmente:**
  - Permite a cualquier trabajador reportar sin login qué detectó (`descripcion`) y dónde (`lugar`).
  - Privacidad por diseño: es 100% anónimo por defecto; solo si el trabajador escribe voluntariamente su nombre, RUT o contacto aparece y se exige el checkbox de consentimiento Ley 21.719. El hallazgo entra directo al módulo `/panel/reportes-riesgo` marcado como externo (`reportado_por_externo = True`).
- **Brechas detectadas:**
  - Tiene el **mismo bug de `API_URL`** descrito en el punto 2.2.
  - A diferencia del formulario interno del prevencionista, este formulario público QR no incluye input para tomar/adjuntar foto del peligro, y en `/panel/reportes-riesgo` falta un botón/modal para descargar e imprimir este QR.

#### 2.4. Firma Móvil QR de Entrega de EPP y RIOHS
- **Archivos:** [`ModalQRFirmaMovilEPP.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/epp-riohs/components/ModalQRFirmaMovilEPP.tsx)
- **Estado:** 🔴 **Roto / No Implementado (404)**
- **Realidad en código:** El modal dentro de `/panel/epp-riohs` genera un código QR y enlace WhatsApp apuntando a `/participacion/firma-epp?...`. **Esa página no existe en Next.js (arroja 404)** y tampoco existe un endpoint público en Django para firmar entregas de EPP sin sesión iniciada (la firma de EPP solo funciona presencialmente en la pantalla/tablet del prevencionista).

---

### PILAR 3: GESTIÓN ESTRATÉGICA Y MATRICES D.S. N° 44 (DASHBOARD)

#### 3.1. Dashboard Ejecutivo del Cliente (Centro de Comando SST)
- **Archivos:** [`panel/cliente/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/cliente/page.tsx), `DashboardStatsView` ([`views.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/views.py#L1934-L2241))
- **Estado:** 🟢 **100% Operativo (Telemetría Real en Vivo)**
- **Qué hace actualmente:**
  - **Tacómetro Semicircular SVG (`Índice Global de Blindaje SST 0–100%`):** Pondera en tiempo real inspecciones D.S. 594 (25%), sesiones CPHS (20%), firmas EPP/RIOHS (20%), cumplimiento documental de contratistas (15%) y avance anual de capacitaciones PAC (20%), restando `-12 pts` por cada alerta legal crítica abierta.
  - **Radar de Plazos Fatales (`alertas_perentorias`):** Alertas pulsantes generadas por el backend cuando hay DIAT >24h pendientes/vencidas, denuncias Ley Karin próximas a vencer (72h), mandato CPHS vencido/por vencer o contratistas con documentos críticos vencidos, con botón directo `Gestionar Ahora →`.
  - **4 Anillos Radiales + Pirámide Preventiva de Bird/Heinrich + Balanza Actos vs Condiciones.**
  - **4 Gráficos SVG Nativos Interactivos:** Donut de severidad de riesgos, Barras de siniestralidad SUSESO (Trabajo/Trayecto/Incidente), Línea de tendencia de últimas 5 auditorías (meta 85%) y **Malla Anual CPHS de 12 meses (`Ene–Dic`)** según Art. 39 D.S. 44.
  - **Centro de Vigilancia Documental:** 4 columnas con los últimos 5 registros reales de Inspecciones, Accidentes, Entregas EPP y Charlas PAC.

#### 3.2. Semáforo Satelital de Radiación UV y Estrés Térmico + Cartel Mural D.S. 594
- **Archivos:** [`ClimaUvWidget.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/components/ClimaUvWidget.tsx), [`ModalCartelMural.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/components/ModalCartelMural.tsx), `ClimaUvView` ([`views.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/views.py#L4049-L4265))
- **Estado:** 🟢 **100% Operativo (Integración Satelital Externa Real)**
- **Qué hace actualmente:**
  - Conecta en vivo con la API meteorológica **`api.open-meteo.com`** (con caché de 30 min y coordenadas de 18 ciudades chilenas o comuna de la faena).
  - Muestra tacómetro UV (`0–14`), nivel de riesgo MINSAL (`BAJO` a `EXTREMO`), temperatura, humedad, horario de peligro y **Alerta Roja de Estrés Térmico (Enmienda ISO 2024)** cuando la sensación térmica es `≥ 32°C`.
  - **Generador de Cartel Mural D.S. 594 Art. 109:** Maqueta e imprime (`window.print()`) el cartel diario obligatorio para publicar en faena con semáforo UV del día, medidas preventivas y doble firma física (Prevencionista + CPHS/Supervisor).

#### 3.3. Matriz Legal Automatizada por Rubro
- **Archivos:** [`panel/matriz-legal/*`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/matriz-legal/page.tsx), `MatrizLegalViewSet`, [`seeder_requisitos.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/seeder_requisitos.py)
- **Estado:** 🟢 **100% Operativo** *(evidencia solo textual)*
- **Qué hace actualmente:**
  - Base normativa autosembrada con **25 cuerpos legales chilenos vigentes** (D.S. 44, Ley 16.744, D.S. 594, Ley Karin, Ley 20.123/D.S. 76, PREXOR, PLANESI, TMERT, UV, etc.), artículos exactos, organismo fiscalizador (`DT`, `SEREMI`, `SUSESO`, `SERNAGEOMIN`, `SMA`, `SEC`, etc.) y sanciones.
  - **Generador Inteligente:** Al seleccionar una empresa, cuenta automáticamente sus trabajadores y contratistas en BD para pre-activar umbrales legales (`≥10` RIOHS, `≥25` CPHS, `≥100` Depto. Prevención, régimen subcontratación), permite elegir entre **10 macro-rubros económicos** y **9 condiciones operativas críticas** (altura, sílice, ruido, químicos, espacios confinados, etc.) y genera la matriz aplicable en un clic.
  - **Auditoría y Reporte Oficial:** Calcula `%` de cumplimiento y semáforo (`OPTIMO ≥85%`, `REGULAR ≥60%`, `CRITICO <60%`), filtra por organismo/estado, permite evaluar cada artículo (`CUMPLE`, `EN_PROCESO`, `NO_CUMPLE`, `NO_APLICA`) con responsable, fecha y evidencia escrita, y genera **Informe Oficial A4 Imprimible** con folio `ML-000XXX` y firmas.
- **Limitación menor:** El campo de evidencia es texto (folios/referencias); no incluye subida de archivo PDF adjunto por requisito.

#### 3.4. Matriz de Riesgos MIPER / IPERC 5x5 (Guía ISP + D.S. N° 44)
- **Archivos:** [`panel/matriz-riesgos/*`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/matriz-riesgos/page.tsx), `MatrizRiesgoMiperViewSet`
- **Estado:** 🟢 **100% Operativo + Único Módulo con Operación Offline Real**
- **Qué hace actualmente:**
  - **Cruce Climático Inteligente en Vivo:** Cruza la matriz de la faena con el satélite UV/térmico; si detecta UV `≥ 6` o sensación `≥ 32°C` y la matriz no contempla riesgo `CLIMATICO`, lanza alerta crítica y con 1 clic (`⚡ Incorporar Peligro Climático`) prellena el asistente completo con los datos meteorológicos reales y controles D.S. 594.
  - **Asistente Metodológico de 5 Pasos con Bloqueos Legales:**
    1. Proceso, actividad (`Rutinaria / No Rutinaria / Emergencia`), puesto, peligro y agente.
    2. Consecuencia, flag **Accidente Grave/Fatal (Circular 3336)** y **Trabajadores Especialmente Sensibles (Art. 11 D.S. 44)**.
    3. Evaluación de **Riesgo Puro 5x5** ($P \times C$ de `1` a `25`: Bajo, Medio, Alto, Crítico).
    4. Controles existentes en terreno.
    5. **Jerarquía Legal de 5 Controles** (*1. Eliminación, 2. Sustitución, 3. Ingeniería, 4. Administrativos, 5. EPP certificado ISP*) + **Riesgo Residual 5x5** y `%` de reducción.
    - *Candados normativos en cliente y servidor:* Prohíbe reducir el riesgo residual sin declarar controles reales (Arts. 9-10 D.S. 44) y prohíbe subvalorar un peligro marcado como Grave/Fatal por debajo de severidad 4 o magnitud 17 (Circular 3336).
  - **Mapa de Calor Interactivo 5x5 (`MatrizCalorWidget`):** Compara visualmente la migración de peligros entre `🔥 Riesgo Puro` y `🛡️ Riesgo Residual` celda por celda.
  - **Soporte Offline Real (`IndexedDB`):** Guarda las matrices visitadas localmente (TTL 24h) y, si se corta internet en faena al crear o editar peligros, los encola en `offline_queue` (TTL 72h) para sincronizarlos automáticamente al recuperar conexión.
  - **Sábana Industrial Imprimible:** Formato horizontal (`landscape`) de 19 columnas con **Triple Visado Legal** (Experto SNS + CPHS + Representante Legal).

#### 3.5. Comité Paritario de Higiene y Seguridad (CPHS — Arts. 23 al 49 D.S. N° 44)
- **Archivos:** [`panel/comite-paritario/*`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/comite-paritario/page.tsx), `ComiteParitarioViewSet`, `MiembroCPHSViewSet`, `ActaSesionCPHSViewSet`
- **Estado:** 🟢 **100% Operativo** *(con alerta 15 días REL DT pendiente de mostrar en UI)*
- **Qué hace actualmente:**
  - **Constitución y Vigencia:** Crea comités por empresa/faena calculando automáticamente el mandato legal de 2 años (730 días), semáforo de renovación (`≤60 días`), avance de las 12 sesiones ordinarias del año y tasa de cumplimiento de acuerdos.
  - **Estructura Paritaria Bilateral (12 Cupos):** Administra 3 Titulares + 3 Suplentes Patronales y 3 Titulares + 3 Suplentes Laborales, validando **RUT Módulo 11** en vivo, paridad 3+3, fuero laboral, causales legales de cese (Art. 31 D.S. 44) y reasignación automática de Presidente/Secretario.
  - **Libro Digital de Actas con Candado de Quórum (Art. 40 D.S. 44):** Impide guardar un acta si no asiste al menos 1 representante de la empresa y 1 de los trabajadores. Numera actas correlativamente, permite tachar acuerdos cumplidos en tiempo real (`cambiar-estado-acuerdo`) e imprime el **Acta Oficial Fiscalizable** autocompletando firmas de Presidente y Secretario.
- **Detalle pendiente en UI:** El backend ya calcula `alerta_plazo_rel_15dias` y almacena `folio_registro_rel_dt` (plazo de 15 días hábiles para registrar la constitución en la DT), pero el frontend aún no muestra ese campo ni esa alerta.

---

### PILAR 4: OPERACIÓN DIARIA EN FAENA Y SINIESTRALIDAD (DASHBOARD)

#### 4.1. Entrega de EPP y Reglamento Interno RIOHS (Ley N° 16.744 Arts. 67-68 y Ley N° 19.799)
- **Archivos:** [`panel/epp-riohs/*`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/epp-riohs/page.tsx), `EntregaEPPViewSet`
- **Estado:** 🟢 **100% Operativo en Firma Presencial** *(🔴 QR remoto roto, ver 2.4)*
- **Qué hace actualmente:**
  - KPIs de entregas del mes, unidades históricas y `%` de cobertura de trabajadores con RIOHS entregado.
  - **Registro Presencial con Firma Táctil (`SignatureCanvas`):** Selector rápido de 8 EPP con certificaciones NCh/ISP + ítems personalizados (talla, cantidad, marca, motivo), check de entrega de RIOHS con versión, declaración de inducción Art. 53 D.S. 594 y captura de firma táctil en pantalla.
  - **Blindaje Legal Ley 19.799:** Cifra el trazo Base64 de la firma en BD (`EncryptedTextField`), registra IP del dispositivo y **bloquea a nivel servidor cualquier edición o eliminación posterior (`HTTP 405`)**, auditando cada lectura y creación.
  - **Comprobante Oficial A4 Imprimible (`Ver / DT`):** Con cláusulas legales, firma digital incrustada, IP y timbre.

#### 4.2. Reportes de Riesgo, Inspecciones Visuales y Hallazgos en Terreno
- **Archivos:** [`panel/reportes-riesgo/*`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/reportes-riesgo/page.tsx), `ReporteRiesgoViewSet`
- **Estado:** 🟢 **100% Operativo** *(con bug menor de clase CSS al imprimir informe)*
- **Qué hace actualmente:**
  - **8 Plantillas Rápidas Normativas** (Extintores DS 594, Andamios DS 76, Tableros Eléctricos, Sílice PLANESI, UV, TMERT/MMC, Evacuación, Falta EPP) que prellenan norma infringida, controles y plazo sugerido.
  - **Levantamiento con Evidencia Fotográfica:** Comprime fotografías automáticamente en el navegador (`<canvas>` máx. 1200px JPEG `0.78`), evalúa criticidad con calculadora `P (1-3) × S (1-3)`, asigna Jerarquía de Control ISO 45001, responsable y fecha límite.
  - **Gestión de Cierre, Filtros Avanzados y Exportación:** 8 filtros combinados, semáforo de plazos vencidos, flujo de cierre/subsanación (`ModalResolverReporte`), **descarga directa a Excel/CSV UTF-8** y generador de **Informe Técnico de Visita en Terreno A4** (Art. 66 Ley 16.744).
- **Detalles detectados:** `ModalInformeVisita.tsx` usa `className="no-print"` (no definida en `globals.css`) en vez de `print:hidden`, haciendo que los controles superiores aparezcan al imprimir; además `empresa_faena` es texto libre (no FK a `Empresa`).

#### 4.3. Checklists e Inspecciones Estructuradas
- **Archivos:** [`panel/inspecciones/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/inspecciones/page.tsx), `PlantillaInspeccionViewSet`, `InspeccionViewSet`
- **Estado:** 🟡 **Operativo pero Básico**
- **Qué hace actualmente:**
  - Ejecuta listas de chequeo (`Sí / No / N/A`) desde plantillas cargadas en BD, exige observación obligatoria en cada respuesta `No`, calcula automáticamente el `%` de conformidad y guarda historial con nombre y RUT del inspector.
- **Limitaciones:** La firma es solo texto tipiado (no usa `SignatureCanvas`), no vincula la inspección a una `Empresa`/`CentroTrabajo`, no adjunta fotos por ítem, no tiene botón de impresión A4 y las plantillas solo se crean desde Django Admin.

#### 4.4. Hub de Capacitaciones: Charlas PAC con QR, Academia On-Demand y Relatores
- **Archivos:** [`panel/capacitaciones/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/capacitaciones/page.tsx), [`nueva/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/capacitaciones/nueva/page.tsx), [`[id]/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/capacitaciones/%5Bid%5D/page.tsx)
- **Estado:** 🟡 **Mixto (Submódulos A y C 100% Reales / Submódulo B Academia Simulado)**
- **Qué hace actualmente:**
  - **Submódulo A — Gestión PAC y Charlas en Faena (🟢 Real):** KPIs del Programa Anual de Capacitación, creación de temas personalizados con minutos legales D.S. 44 (ODI 1h, Género 8h, CPHS 20h, Charla 5 min), programación de sesiones, proyección de **QR en vivo con polling cada 4s** para recibir firmas desde los celulares de la cuadrilla, cierre formal de charla y emisión de **Acta Oficial de Asistencia A4** con firmas gráficas y control de marca blanca/marca de agua según plan. *(Bug puntual: si se agrega un asistente manual en pantalla sin cerrar aún el acta, el polling de 4s lo sobrescribe porque el agregado manual no se guarda hasta finalizar).*
  - **Submódulo B — Academia HD On-Demand (🔴 Simulado / Demo):** Lista 11 conferencias normativas sembradas en BD, pero los videos apuntan a clips públicos de prueba de Google (`BigBuckBunny.mp4`, etc.), el backend envía el índice de la respuesta correcta en el JSON, la calificación del examen no se guarda en BD, y la pestaña `Certificado` permite imprimir un diploma prellenado con nombre ficticio, QR SVG decorativo no verificable y sin bloquear a quien no aprobó el examen.
  - **Submódulo C — Solicitud de Relator Externo (🟢 Real):** Permite cotizar relatores especialistas (Psicólogo Ley Karin, Kinesiólogo TMERT, Instructor Fuego, Higienista PREXOR/PLANESI) guardando y consultando el estado real de las solicitudes en `/api/solicitudes-capacitacion/` *(solo el botón secundario de WhatsApp tiene un número placeholder `56999999999`)*.

#### 4.5. Investigación de Accidentes, Semáforo DIAT 24h y Protocolo Circular SUSESO 3336
- **Archivos:** [`panel/accidentes/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/accidentes/page.tsx), [`nueva/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/accidentes/nueva/page.tsx), [`[id]/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/accidentes/%5Bid%5D/page.tsx), `InvestigacionAccidenteViewSet`
- **Estado:** 🟢 **100% Operativo y Cifrado** *(con brechas puntuales en UI)*
- **Qué hace actualmente:**
  - **Índices NCh 436:** Calcula automáticamente **Tasa de Frecuencia (`IF`)** y **Tasa de Gravedad (`IG`)** por millón de horas-hombre, días perdidos y casos CTP.
  - **Control Fatal DIAT 24 Horas:** Calcula automáticamente la cuenta regresiva de 24h desde la hora del siniestro (`🟢 DIAT Formalizada`, `🟡 En Plazo: Xh`, `🔴 DIAT Vencida`) y permite registrar el folio DIAT tramitado ante la mutualidad.
  - **Candado Circular SUSESO N° 3336 (Accidentes Graves y Fatales):** En el asistente de 4 pasos, si se marca accidente grave/fatal, despliega las 9 causales SUSESO, botones directos a `600 42 000 22` y portal DT, y **bloquea el registro** mientras no se confirmen la auto-suspensión inmediata de faena y la notificación oficial.
  - **Metodología de Investigación y Privacidad:** Registra Causas Inmediatas, Causas Básicas, **5 Porqués** y Plan de Acción; cifra todos los datos clínicos/personales del afectado en BD (`EncryptedTextField` + `rut_hmac`); y emite el **Expediente Oficial de Investigación A4** con triple firma.
- **Brechas puntuales en UI:**
  - El botón eliminar (`✕`) en la tabla falla siempre porque el backend bloquea correctamente `DELETE` con `HTTP 405` (retención obligatoria Art. 76 Ley 16.744).
  - El backend ya soporta `arbol_de_causas` (eDoc 143 SUSESO), plazo 30 días y resolución de reanudación de faena, pero esos campos aún no tienen formulario en el frontend.

#### 4.6. Gestión de Contratistas y Subcontratación (Ley N° 20.123 / D.S. N° 76)
- **Archivos:** [`panel/contratistas/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/contratistas/page.tsx), [`[id]/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/contratistas/%5Bid%5D/page.tsx), `ContratistaViewSet`
- **Estado:** 🟡 **Operativo en BD, con regla de validación permisiva**
- **Qué hace actualmente:**
  - Registra empresas contratistas y proveedores vinculados a Empresa Mandante y Faena.
  - **Carpeta de Acreditación Documental:** Carga archivos reales (`F30`, `F30-1`, Seguro Ley 16.744, Contratos, ODI, RIOHS) calculando vencimientos automáticos (`VIGENTE`, `POR_VENCER ≤30d`, `VENCIDO` -> alerta en Dashboard principal).
  - **Nómina de Personal Externo:** CRUD completo de trabajadores subcontratados autorizados en obra.
- **Limitación de negocio:** Hoy el backend marca a un contratista como `🟢 AL_DIA` apenas tenga 1 documento cualquiera vigente (no exige un checklist mínimo obligatorio de `F30` + `F30-1` + `ODI` + `Seguro`).

---

### PILAR 5: CANAL FORMAL RESERVADO LEY KARIN (LEY N° 21.643) Y CLIMA LABORAL

#### 5.1. Expediente Confidencial Ley Karin y Buzón Laboral
- **Archivos:** [`panel/buzon-digital/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/buzon-digital/page.tsx), `DenunciaLeyKarinViewSet`, `SugerenciaLaboralViewSet`
- **Estado:** 🟢 **Altamente Desarrollado y Blindado** *(falta solo botón de cierre de investigación interna)*
- **Qué hace actualmente:**
  - **Minimización y Reserva Legal (Art. 211-B CT):** En el listado general oculta por completo los nombres, RUTs y relatos; solo exhibe el código `KARIN-2026-XXXXXXXX`, materia, empresa y los semáforos legales.
  - **Doble Reloj Legal Automático:** Controla los **3 días hábiles (72h)** para adoptar medidas de resguardo / derivar a la Dirección del Trabajo (`ROJO ≤12h`, `AMARILLO ≤24h`) y los **5 días hábiles** para informar a la Mutualidad (Anexo 67 SUSESO y atención psicológica temprana).
  - **Trazabilidad Forense Inmutable (`AuditLogAccesoDenuncia`):** Cada vez que un usuario autorizado hace clic para abrir y desencriptar un expediente, o registra medidas de resguardo, o deriva a DT / Mutualidad (con subida de comprobante Anexo 67), queda grabado un registro inmutable (imposible de editar o borrar por ORM y HTTP 405) con usuario, acción, IP y hora exacta, visible al pie del expediente.
  - **Generador de QR Multi-Tenant por Empresa:** Crea e imprime el código QR exclusivo de cada empresa cliente para pegar en faenas y comedores.
  - **Pestaña de Sugerencias y Clima Laboral:** Permite revisar sugerencias anónimas o identificadas y registrar respuesta/aplicación.
- **Brecha puntual:** La UI tiene filtros para `INVESTIGACION_INTERNA` y `FINALIZADA`, pero aún no tiene los botones/modales para pasar una denuncia a investigación interna (30 días) ni para cerrarla formalmente con sus conclusiones.

---

### PILAR 6: SEGURIDAD CRIPTOGRÁFICA, LEY N° 21.719, PWA OFFLINE Y ADMINISTRACIÓN

#### 6.1. Autenticación Blindada, Contraseñas HIBP y MFA TOTP (2FA)
- **Archivos:** [`(auth)/ingreso/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(auth)/ingreso/page.tsx), [`(auth)/registro/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(auth)/registro/page.tsx), [`utils/api.ts`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/utils/api.ts), [`mfa.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/mfa.py), [`authentication.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/authentication.py), [`validators.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/validators.py)
- **Estado:** 🟢 **100% Operativo (Nivel Enterprise)**
- **Qué hace actualmente:**
  - **Cero tokens en `localStorage`:** Access Token vive solo en memoria RAM de JS (15 min) y Refresh Token (7 días, rotativo con blacklist) viaja exclusivamente en Cookie `HttpOnly + Secure`. Al cerrar sesión purga cookies, cachés del Service Worker e `IndexedDB`.
  - **Validador Have I Been Pwned (k-anonymity SHA-1):** Impide registrar o cambiar a contraseñas filtradas en brechas públicas mundiales sin enviar la clave en claro.
  - **MFA TOTP RFC 6238 + 8 Códigos de Respaldo:** Compatible con Google Authenticator / Authy / Microsoft Authenticator, con protección anti-replay, códigos de emergencia de un solo uso descargables en `.txt` y **obligatoriedad automática** (`MFAJWTAuthentication`) para cuentas corporativas, subcuentas, moderadores y superadmins, además de blindar el login de Django Admin (`/sst-control-panel/`).
- **Faltante:** No existe flujo de *"¿Olvidaste tu contraseña?"* (es un enlace `#` sin backend SMTP).

#### 6.2. Mi Perfil y Autoservicio Completo de Privacidad ARCO-POL (Ley N° 21.719)
- **Archivos:** [`panel/perfil/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/perfil/page.tsx), [`(public)/derechos-arco/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/derechos-arco/page.tsx), [`arco.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/arco.py), [`crypto.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/crypto.py), [`middleware.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/middleware.py)
- **Estado:** 🟢 **100% Operativo (Diferenciador Legal-Tech muy alto)**
- **Qué hace actualmente:**
  - Gestión de cuenta, subida de foto de perfil con Drag & Drop, cambio de contraseña y enrolamiento/regeneración MFA.
  - **Autoservicio ARCO-POL en 1 clic desde Mi Perfil:**
    - **Portabilidad (Art. 9):** Descarga inmediata de todos los datos del titular en **JSON estructurado o CSV sanitizado**.
    - **Rectificación (Art. 6), Oposición (Art. 8) y Switch de Comunicaciones.**
    - **Supresión Inteligente con Deber de Conservación SST (Art. 7 vs Ley 16.744 / Código Tributario):** Elimina/anonimiza datos opcionales y cierra la cuenta, pero retiene automáticamente por mandato legal registros de accidentes, EPP, capacitaciones y denuncias Ley Karin menores a 5 años (y suscripciones menores a 6 años). *(Nota: se detectó un bug puntual en `arco.py:1575` que referencia `Trabajador.ESTADO_INACTIVO` en lugar de `ESTADO_DESVINCULADO` cuando se fuerza anonimización de un trabajador >5 años).*
  - **Portal Público `/derechos-arco` + Middleware `HTTP 423 Locked`:** Permite a cualquier trabajador o tercero ingresar solicitudes (`ACCESO`, `RECTIFICACION`, `SUPRESION`, `OPOSICION`, `PORTABILIDAD`, `BLOQUEO`) y seguir su estado por UUID sin exponer PII (incluyendo plazo de 30 días y bloqueo provisional en 2 días hábiles). Cuando un titular tiene bloqueo provisional activo, `ARCOBloqueoProvisionalMiddleware` congela automáticamente cualquier mutación sobre sus registros en la API devolviendo `HTTP 423 Locked`.
  - **Criptografía `MultiFernet` + Comandos de Gobernanza:** Cifrado AES-128-CBC + HMAC con llave separada `FIELD_ENCRYPTION_KEY`, rotación sin caída (`cifrar_y_rotar_campos`), índice ciego `rut_hmac`, purga programable (`purgar_datos_vencidos`), bitácora `AuditLogEventoSeguridad`, modelo `RegistroBrechaSeguridad` (Art. 14 sexies) y páginas legales `/privacidad` y `/terminos`.

#### 6.3. Arquitectura PWA e Instalación Móvil / Modo Faena Offline
- **Archivos:** [`PwaManager.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/components/PwaManager.tsx), [`BarraConectividad.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/components/BarraConectividad.tsx), [`offlineStorage.ts`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/utils/offlineStorage.ts), [`public/sw.js`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/public/sw.js)
- **Estado:** 🟡 **Instalador PWA y Motor Listos, pero Offline conectado a 1 solo módulo**
- **Qué hace actualmente:**
  - Botón inteligente de instalación en Android/Windows (`beforeinstallprompt`) y guía visual paso a paso para iPhone/iPad Safari.
  - Service Worker `v1.2` con política *Privacy-by-Default* (nunca cachea en disco compartido endpoints con datos personales; solo cachea assets estáticos y los 8 catálogos públicos sin PII).
  - Motor `IndexedDB` con cola Outbox de sincronización automática (`BarraConectividad`).
- **Realidad importante:** Hoy **`offlineStorage.ts` solo está conectado a `/panel/matriz-riesgos`** (y únicamente si la pestaña ya estaba abierta antes de perder señal). Ningún otro módulo del panel ni las firmas QR de capacitaciones/reportes guardan datos offline todavía.

#### 6.4. Paneles de Consultora, Moderador, Superadmin y Maestro de Empresas
- **Archivos:** [`panel/consultora/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/consultora/page.tsx), [`panel/admin-moderador/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/admin-moderador/page.tsx), [`panel/superadmin/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/superadmin/page.tsx)
- **Estado:** 🔴 **Maquetas Estáticas en React (Gestión real delegada a Django Admin)**
- **Realidad en código:**
  - **`/panel/consultora`:** 100% maqueta estática (asientos `3/5` y subcuentas `pedro.campos` / `maria.valenzuela` hardcodeados; botón `+ Invitar Prevencionista` sin acción y sin endpoints REST para invitar asientos hijos).
  - **`/panel/admin-moderador`:** Maqueta estática con botones sin `onClick` (solo tiene un enlace externo real al Django Admin de plantillas; el CRUD real en React de noticias y plantillas está en `/noticias` y `/documentos`, no aquí).
  - **`/panel/superadmin`:** Los KPIs (`\$1.450.000 MRR`, `342 usuarios`) y la tabla son estáticos; lo funcional son sus **3 botones superiores que abren las vistas reales del Django Admin** (General, Solicitudes ARCO-POL y Brechas Art. 14 sexies).

---

## 4. RESUMEN CONSOLIDADO DE BRECHAS CRÍTICAS Y DEUDA TÉCNICA DETECTADA

Estos son los puntos exactos que hoy impiden un flujo autoservicio perfecto o están simulados:

| Prioridad | Hallazgo Verificado en Código | Impacto Real en el Producto |
| :---: | :--- | :--- |
| **P0 — Bloqueante Onboarding** | **No existe pantalla en el Frontend para crear/editar `Empresas`, `Centros de Trabajo` ni `Trabajadores`** | Aunque el backend tiene `EmpresaViewSet`, `CentroTrabajoViewSet` y `TrabajadorViewSet` listos, en todo `frontend/src` solo existen llamadas `GET`. Un cliente nuevo que se registra no tiene desde React dónde crear su primera empresa, sus faenas ni su nómina de trabajadores (dependencia indispensable para Matriz Legal, MIPER, CPHS, EPP, Contratistas y Buzón QR). |
| **P0 — Bug Rutas QR** | **Construcción errónea de `API_URL` en `/participacion/[uid]/buzon` y `/reportar`** | No usan `getApiUrl()`, provocando `404` en producción si `NEXT_PUBLIC_API_URL` no termina en `/api` y fallo de conexión al escanear desde celulares en red local. |
| **P0 — Monetización** | **Cambio de plan gratuito sin pasarela de pago + Todos los módulos SST gratis en Plan Básico** | Cualquier usuario puede activar el Plan Consultora (\$79.900) gratis en `/planes`, y aunque no cambie de plan ya tiene acceso ilimitado a todos los módulos del dashboard en el Plan Básico (\$0). |
| **P1 — Flujo Roto** | **QR de Firma Móvil de EPP (`/participacion/firma-epp`) da 404** | `ModalQRFirmaMovilEPP` genera un QR a una ruta y endpoint público que no existen. |
| **P1 — Bug Backend** | **`AttributeError: Trabajador.ESTADO_INACTIVO` en [`arco.py:1575`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/arco.py#L1575)** | El modelo `Trabajador` define `ESTADO_DESVINCULADO`, no `ESTADO_INACTIVO`; arrojará error `500` al ejecutar anonimización forzada o >5 años de un trabajador. |
| **P1 — Infra / Correos** | **Sin SMTP (0 correos/alertas/recuperar clave), disco efímero en Render y `seed.py` en `build.sh`** | No hay reseteo de contraseña olvidada ni alertas por email de plazos fatales (Ley Karin 72h / DIAT 24h); los archivos subidos se pierden al redesplegar en Render free tier; y `build.sh` siembra `"Constructora Alerce SpA"` en cada deploy. |
| **P2 — Simulaciones UI** | **Paneles `consultora`, `admin-moderador`, `superadmin` y `Academia HD` (videos/exámenes/diplomas) mockeados** | Muestran datos ficticios o sin persistencia real en BD, restando credibilidad si un cliente corporativo entra a esas secciones. |
| **P2 — Bugs Puntuales UI** | Enlaces `/panel/investigaciones` (404 en Landing), botón `✕` eliminar accidente (`405`), polling 4s borrando asistentes manuales en `capacitaciones/[id]`, y clase `.no-print` faltante en `ModalInformeVisita`. | Detalles rápidos de corregir (15–30 min en total). |

---

## 5. MATRIZ BASE PARA EVALUAR QUÉ TIENE MÁS VALOR (GUÍA DE DECISIÓN)

Para facilitar su sesión de evaluación estratégica, todas las capacidades actuales de la web se agrupan en **4 niveles según su valor real de mercado y madurez técnica actual**:

### 🏆 Nivel 1: "Las Joyas" — Máximo Valor Comercial y Diferenciación (Ya construidas y sólidas)
Son funciones profundas, difíciles de replicar por competidores genéricos y con dolor legal/multas altísimas en Chile (2026):
1. **Ecosistema D.S. N° 44 Integrado (Matriz MIPER 5x5 + Cruce Climático UV/ISO 2024 + Matriz Legal Automática + CPHS Digital con Candado de Quórum):** Resuelve el corazón regulatorio obligatorio para toda empresa en Chile con validaciones normativas reales e informes listos para fiscalización DT/SEREMI.
2. **Canal Reservado Ley Karin (Ley N° 21.643) con QR por Empresa, Cifrado AES+HMAC, Reloj 72h/5d y Auditoría Inmutable:** Resuelve una urgencia legal transversal (toda empresa chilena necesita canal confidencial trazable y demostrable ante la DT y Mutualidades).
3. **Investigación de Accidentes con Reloj DIAT 24h, Candado Circular SUSESO 3336 e Índices IF/IG:** Alto valor ejecutivo para gerencias y prevencionistas ante siniestros graves.
4. **Blindaje Técnico Ley N° 21.719 (Cifrado en reposo, MFA TOTP, Autoservicio ARCO-POL JSON/CSV y Middleware `423 Locked`):** No solo protege a HD Prevención frente a datos sensibles laborales/salud, sino que sirve como **caso vivo demostrable** para vender su servicio de consultoría/adecuación Ley 21.719 a otros SaaS.
5. **Dashboard Ejecutivo con Tacómetro de Blindaje SST + Semáforo Satelital UV y Cartel Mural D.S. 594 Imprimible:** Excelente impacto visual ("efecto wow" inmediato en demos comerciales).

### ⚡ Nivel 2: Alto Valor Operativo en Terreno (Requieren ajustes cortos para quedar redondos)
1. **Asistencia a Charlas/ODI con Firma Táctil por QR (`/panel/capacitaciones` Submódulo A + `/capacitaciones/firmar/[uid]`):** Muy valorado en faena ("cero papel"). Solo requiere corregir el pequeño roce del polling con asistentes manuales y conectar `offlineStorage` si quieren cumplir la promesa offline.
2. **Entrega de EPP y RIOHS con Firma Táctil Inmutable Ley 19.799 (`/panel/epp-riohs`):** Muy sólido en tablet/pantalla presencial. Decisión clave: **ocultar temporalmente el botón de QR remoto** (que hoy da 404) o construir la página pública `/participacion/firma-epp`.
3. **Hallazgos en Terreno con Fotos y Plantillas DS 594 (`/panel/reportes-riesgo`) + QR Público:** Muy completo; solo requiere arreglar `API_URL` en la vista QR, cambiar `.no-print` por `print:hidden` y vincular a la tabla `Empresa`.
4. **Control de Contratistas F30/F30-1 (`/panel/contratistas`):** Alto valor para mandantes (construcción, minería, industria); gana mucho valor si se exige el checklist mínimo documental (`F30` + `F30-1` + `ODI`) para marcar `AL_DIA` y se conecta S3/R2 para persistir los PDFs.
5. **Módulo Maestro de Onboarding (`Empresas`, `Faenas/Centros` y `Nómina de Trabajadores`):** **Imprescindible construir esta pantalla en el Frontend** (el backend ya existe al 100%) para que todo el Nivel 1 y Nivel 2 sea 100% autoservicio desde el minuto 1 tras registrarse.

### 💰 Nivel 3: Funciones que Requieren Redefinición de Negocio / Monetización
1. **Estructura de Planes y Paywall (`/planes`):** Definir qué módulos SST pertenecen a cada plan (ej. bloquear Ley Karin, Contratistas, Multi-Empresa o Generador Automático de Matriz Legal en el Plan Básico gratuito) e integrar cobro real (Flow / MercadoPago / Webpay / Stripe) o flujo asistido de activación comercial (para cerrar la puerta a activaciones gratuitas vía `cambiar-plan`).
2. **Gestión Multi-Asiento de Consultoras (`/panel/consultora`):** El aislamiento multi-tenant en backend (`get_usuarios_grupo`) **ya funciona**, pero falta decidir si vale la pena construir el CRUD de invitación de subcuentas ahora o vender primero planes individuales/empresa y habilitar asientos en una etapa 2.

### ✂️ Nivel 4: Candidatos a Simplificar, Ocultar o Posponer (Bajo retorno hoy / Alta distracción)
1. **Submódulo "Academia HD" de Videos Grabados On-Demand (`BigBuckBunny`, examen sin BD y diploma con QR falso):** Compite con OTECs/mutualidades gratuitas y hoy tiene datos demo visibles. Ocultar esa pestaña temporalmente evita fricción de credibilidad y permite enfocar capacitaciones 100% en **Gestión PAC + Firma QR en Terreno + Cotizador de Relatores**.
2. **Promesa de "+370 Formatos Editables en la Nube" (`/documentos` y `/documentos/editar/[id]`):** Hoy el editor solo soporta 4 formularios fijos. Conviene evaluar si tiene mucho más valor posicionar HD Prevención como **Software Vivo de Gestión y Blindaje Legal D.S. 44 / Ley Karin** (donde los documentos oficiales salen listos desde Matriz Legal, MIPER, CPHS, EPP, Charlas y Accidentes) dejando `/documentos` como una biblioteca simple de descarga directa de plantillas reales sin sobreprometer edición cloud universal.
3. **Paneles Mockeados de `Moderador` y `Superadmin` en React:** Dado que el **Django Admin blindado con MFA (`/sst-control-panel/`)** ya resuelve de forma real y segura usuarios, suscripciones, plantillas, solicitudes ARCO y brechas, mantener paneles React con KPIs falsos (`\$1.450.000 MRR`, `342 usuarios`) no aporta valor al cliente final y puede reemplazarse o alimentarse con conteos reales simples.
4. **Checklists simples (`/panel/inspecciones`):** Hoy se solapa parcialmente con `/panel/reportes-riesgo` (que es mucho más rico, con fotos, plantillas DS 594 e informe PDF). Evaluar si fusionarlos o potenciarlo más adelante.

---

## 6. ESTRATEGIA COMERCIAL Y MODELO DE LANZAMIENTO ESCALONADO (GO-TO-MARKET)

Para salir al mercado de inmediato con riesgo financiero cero y financiar la infraestructura cloud con ventas reales, la plataforma se comercializará en **dos olas sincronizadas**:

```mermaid
flowchart LR
    M1["Mes 1: Lanzamiento Biblioteca\n+5.000 Docs + Plan Gratis ($0)\n+ Plan Fundador ($9.990)"] --> M2["Meses 1 a 3: Ventana Fundador\nDemo SST con Topes + Feedback\n(Costo $0 en fotos/PDFs)"]
    M2 --> M3["Mes 2-3+: Escala Completa\nFinanciamiento R2/S3 + SMTP + BD\nPlanes $15.990 a $149.990"]
```

1. **Ola 1 — Mes 1 (Tracción y Caja Inmediata con +5.000 Documentos + Plan Fundador):**
   - **Gancho principal de adquisición:** Biblioteca clasificada de **más de 5.000 documentos, matrices, procedimientos y formatos SST chilenos** listos para descargar en `.docx`, `.xlsx` y `.pdf`.
   - **Plan Gratis (`\$0`):** Permite explorar el buscador público de +5.000 documentos, descargar **10 documentos al mes** y entrar al Panel SST en **Modo Vitrina Bloqueada** (el usuario ve todas las pantallas del software para conocer su valor, pero con candado comercial invitando a subir de plan).
   - **Plan Fundador (`\$9.990 CLP / mes` — Disponible SOLO durante los primeros 3 meses):**
     - Entrega **100 descargas semanales** (~400/mes) de archivos limpios.
     - Otorga acceso exclusivo al **Modo Demo Beta de todos los módulos SST** con límites cuantitativos por módulo, **sin subida de fotos ni PDFs pesados** (manteniendo en `\$0` el costo de almacenamiento de usuarios durante el Mes 1) y con un **botón integrado de Recomendaciones y Feedback de Fundador** en cada módulo para co-diseñar mejoras reales.
2. **Ola 2 — Mes 2 y Mes 3 en adelante (Infraestructura Financiada y Despliegue Operativo Total):**
   - Con los ingresos recurrentes del Mes 1–2 se habilitan los servicios cloud definitivos (**Object Storage S3/Cloudflare R2** para fotografías de terreno, certificados `F30/F30-1` y anexos Ley Karin; **PostgreSQL gestionado con backups PITR**; y **SMTP transaccional** para alertas legales de 24h/72h y recuperación de contraseñas).
   - Se cierra la ventana de 90 días para nuevos ingresos al Plan Fundador y quedan activos los planes operativos completos (**Profesional \$15.990**, **Expert \$29.990**, **Corporativo \$79.990 con 4 asientos** y **Enterprise \$149.990 con 8 asientos y acceso ilimitado a todo**).

---

## 7. ARQUITECTURA DEFINITIVA DE LOS 6 PLANES Y LÍMITES POR FUNCIONALIDAD

Regla comercial estricta: **ningún plan intermedio tiene recursos ilimitados**; cada escalón amplía capacidad operativa real y protege los costos de servidor, reservando el acceso **100% Ilimitado** exclusivamente para el **Plan Enterprise (`\$149.990`)**. Todos estos topes se almacenan en base de datos (`Plan.limites`) para poder ajustarlos desde Django Admin sin tocar código (`-1` = Ilimitado).

| Funcionalidad / Recurso | 1. Gratis (**\$0**) | 2. Fundador (**\$9.990/mes**) *(Solo 3 meses · Demo)* | 3. Profesional (**\$15.990/mes**) | 4. Expert (**\$29.990/mes**) | 5. Corporativo (**\$79.990/mes**) | 6. Enterprise (**\$149.990/mes**) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Asientos totales** | **1** | **1** | **1** | **1** | **4 asientos** *(1 titular + 3)* | **8 asientos** *(1 titular + 7)* |
| **Portal Administrar Asientos** (`/panel/consultora`) | ❌ | ❌ | ❌ | ❌ | ✅ Habilitado | ✅ Habilitado |
| **Marca Blanca en informes** | ❌ | ❌ *(Sello Demo)* | ❌ | ❌ | ✅ Sí | ✅ Sí |
| **Descarga de +5.000 Documentos** | **10 / mes** | **100 / semana** | **150 / semana** | **250 / semana** | **500 / semana** | **Ilimitadas** |
| **Copias editables en nube** | `0` | **5 copias** | **15 copias** | **30 copias** | **80 copias** | **Ilimitadas** |
| **Modo del Software SST** | 🔒 **Vitrina Bloqueada** | 🧪 **Demo + Feedback** | ✅ **Operativo** | ✅ **Operativo** | ✅ **Operativo** | 🚀 **Todo Ilimitado** |
| **Empresas Clientes** | `0` | **3 empresas** | **5 empresas** | **12 empresas** | **35 empresas** | **Ilimitadas** |
| **Faenas / Centros por Empresa** | `0` | **1 faena** | **2 faenas** | **4 faenas** | **10 faenas** | **Ilimitadas** |
| **Trabajadores Registrados** | `0` | **30 total** *(máx 15/emp)* | **100 total** *(máx 40/emp)* | **300 total** *(máx 100/emp)* | **1.000 total** | **Ilimitados** |
| **Matriz de Riesgos MIPER 5x5** | Vitrina 🔒 | **1/emp · 15 peligros** | **2/emp · 45 peligros** | **4/emp · 120 peligros** | **10/emp · 300 peligros** | **Ilimitadas** |
| **Matriz Legal D.S. N° 44** | Vitrina 🔒 | **1 por empresa** *(sello Demo)* | **2 por empresa** | **4 por empresa** | **10 por empresa** | **Ilimitadas** |
| **Comités Paritarios (CPHS)** | Vitrina 🔒 | **1 comité · 2 actas** | **2 comités · 12 actas/año** | **5 comités · 24 actas/año** | **15 comités · 60 actas/año** | **Ilimitados** |
| **Entregas EPP / RIOHS firmadas** | Vitrina 🔒 | **10 / mes** | **50 / mes** | **150 / mes** | **500 / mes** | **Ilimitadas** |
| **Charlas PAC con Firma QR** | Vitrina 🔒 | **3/mes · 15 firmas c/u** | **12/mes · 35 firmas c/u** | **30/mes · 80 firmas c/u** | **100/mes · 200 firmas c/u** | **Ilimitadas** |
| **Hallazgos + Fotos en Terreno** | Vitrina 🔒 | **10/mes · 0 fotos** | **40/mes · 25 fotos/mes** | **100/mes · 80 fotos/mes** | **300/mes · 250 fotos/mes** | **Ilimitados** |
| **Checklists de Inspección** | Vitrina 🔒 | **3 / mes** | **15 / mes** | **40 / mes** | **120 / mes** | **Ilimitados** |
| **Investigación de Accidentes** | Vitrina 🔒 | **2 casos prueba** | **10 / año** | **25 / año** | **80 / año** | **Ilimitadas** |
| **Contratistas + PDFs F30/F30-1** | Vitrina 🔒 | **2 contr. · 0 PDFs** | **5 contr. · 25 PDFs** | **15 contr. · 80 PDFs** | **40 contr. · 250 PDFs** | **Ilimitados** |
| **Canal Ley Karin y Buzón QR** | Vitrina 🔒 | **Demo (3 pruebas)** | **2 empresas (10/año)** | **8 empresas (30/año)** | **35 empresas (100/año)** | **Ilimitado** |
| **Asesorías / Soporte Prioritario** | ❌ | Canal Feedback Fundador | ✅ Acceso catálogo | ✅ Prioritario | ✅ Preferente Equipo | ✅ Dedicado |

---

## 8. ARQUITECTURA DE COBRO Y PASARELAS DE PAGO (`MERCADO PAGO` + `ASTROPAY`)

El código quedará 100% preparado con integración dual y modo sandbox/desarrollo local para que la configuración final de llaves productivas se realice justo antes de subir a producción:

1. **Experiencia de Checkout en `/planes` y `/panel/planes` ([`PlanesView.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/components/PlanesView.tsx)):**
   - Al pulsar *"Contratar Plan"*, se despliega un **Modal Selector de Medio de Pago** con dos opciones:
     - **💳 Mercado Pago Chile (*Checkout Pro*):** Permite pagar en CLP con **CuentaRUT / Redcompra Débito**, Tarjetas de Crédito y saldo Mercado Pago sin rechazos de débito.
     - **🌐 AstroPay (*Merchant Checkout*):** Permite pagar mediante billetera AstroPay, tarjetas y métodos locales/internacionales.
2. **Flujo Seguro Backend + Webhooks Criptográficos (Cero datos de tarjetas en nuestro servidor):**
   - **Modelo `TransaccionPago`:** Registra `uuid`, `usuario`, `plan`, `pasarela` (`MERCADOPAGO` | `ASTROPAY`), `referencia_externa`, `monto_clp`, `estado` (`PENDIENTE`, `APROBADA`, `RECHAZADA`, `EXPIRADA`), timestamps y trazabilidad en `AuditLogEventoSeguridad`.
   - **Creación de orden (`POST /api/pagos/crear-checkout/`):** Crea la preferencia/orden en la API oficial correspondiente enviando `external_reference = str(transaccion.uuid)` y devuelve la URL segura alojada (`checkout_url`).
   - **Confirmación y Activación por 30 Días vía Webhooks Firmados:**
     - `POST /api/pagos/webhook/mercadopago/`: Verifica el header `x-signature` con HMAC-SHA256 (`MP_WEBHOOK_SECRET`) y confirma `status == "approved"` y monto exacto consultando `GET /v1/payments/{id}` antes de activar `Suscripcion` con `fecha_vencimiento = hoy + 30 días`.
     - `POST /api/pagos/webhook/astropay/`: Verifica la firma HMAC del callback con `ASTROPAY_SECRET_KEY` y confirma estado `APPROVED` antes de activar `Suscripcion` por 30 días.
   - **Cierre de brecha en `POST /api/usuarios/cambiar-plan/`:** Queda prohibida la activación directa gratuita de cualquier plan con `precio > 0` (ese endpoint solo permitirá cancelar/volver al Plan Gratis al finalizar ciclo, o uso administrativo por `is_superuser`).
3. **Variables `.env` a completar antes de subir a producción (documentadas en [`.env.example`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/.env.example)):**
   - **Mercado Pago:** `MP_ACCESS_TOKEN`, `MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`.
   - **AstroPay:** `ASTROPAY_ENABLED` (`True`/`False`), `ASTROPAY_ENV` (`sandbox`/`production`), `ASTROPAY_API_KEY`, `ASTROPAY_SECRET_KEY`.

---

## 9. PLAN DE ACCIÓN TÉCNICO INTEGRAL (HOJA DE RUTA DE IMPLEMENTACIÓN)

Este plan unifica **todas las reparaciones técnicas detectadas en el reescaneo** junto con la **nueva estructura de 6 planes, biblioteca de +5.000 documentos, portal de asientos y pasarelas de pago**:

### FASE 1: Motor de 6 Planes, Control de Cuotas y Pasarelas de Pago (`Mercado Pago` + `AstroPay`) — ✅ COMPLETADA
- [x] **1.1. Actualizar modelos `Plan`, `Suscripcion`, `ContadorDescargas` y crear `TransaccionPago` ([`models.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/models.py)):**
  - Añadir `periodo_descargas` (`MENSUAL` para las 10 descargas del Plan Gratis vs `SEMANAL` para planes pagos), `modo_sst` (`VITRINA`, `DEMO_FUNDADOR`, `OPERATIVO`), `es_plan_fundador`, `disponible_hasta` (ventana de 90 días), `contratable_ahora` y `limites` (`JSONField` con todos los topes de la Sección 7).
  - Actualizar [`seed.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/seed.py) con los **6 planes oficiales** (`gratis`, `fundador`, `profesional`, `expert`, `corporativo`, `enterprise`) y separar el sembrado de catálogos base de los datos ficticios para que [`build.sh`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/build.sh) **nunca vuelva a crear `"Constructora Alerce SpA"` en producción**.
- [x] **1.2. Construir el Validador Central de Cuotas (`verificar_cuota_plan`) en [`planes_cuotas.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/planes_cuotas.py) y [`views.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/views.py):**
  - Aplicar validación automática en todos los ViewSets SST: rechazar escrituras en modo `VITRINA` (Plan Gratis), hacer cumplir cada tope numérico por módulo en `DEMO_FUNDADOR` / `OPERATIVO`, bloquear adjuntos binarios cuando `max_fotos == 0` o `max_pdfs == 0` (Mes 1 sin gasto de storage) y permitir `-1` (Ilimitado) en Enterprise `\$149.990`, validando además que `Suscripcion.fecha_vencimiento` esté vigente.
- [x] **1.3. Implementar Módulo de Pagos Dual (`Mercado Pago` + `AstroPay`) en [`pagos.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/pagos.py) y nueva UI de [`PlanesView.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/components/PlanesView.tsx):**
  - Endpoints `crear-checkout`, `estado-transaccion`, `webhook/mercadopago` y `webhook/astropay` (con modo simulador seguro habilitado solo cuando `DJANGO_DEBUG=True` y aún no estén puestas las llaves reales).
  - Bloquear upgrade gratuito en `cambiar-plan` y renovar [`PlanesView.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/components/PlanesView.tsx) con destaque de **Oferta Plan Fundador (3 meses)**, comparativa clara de los 6 planes y modal de elección entre Mercado Pago y AstroPay.

### FASE 2: Biblioteca Escalable para +5.000 Documentos y Descarga Directa (`/documentos`) — ✅ COMPLETADA
- [x] **2.1. Endpoint y Botón de Descarga Directa Original (`GET /api/plantillas-maestras/{id}/descargar/`):**
  - Ocultar la URL directa de `archivo_fuente` en el serializer público para que nadie descargue sin control, validar/descontar 1 cupo (mensual en Gratis o semanal en planes pagos) y entregar el archivo `.docx`, `.xlsx` o `.pdf` original en 1 clic desde cada tarjeta de [`documentos/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/documentos/page.tsx).
- [x] **2.2. Paginación y Búsqueda en Servidor + Catálogo Público Abierto:**
  - Guardar `rubro` y `categoria` indexados en `PlantillaMaestra` y habilitar paginación/filtrado en Django (filtros SQL por texto, rubro, categoría, formato y orden) para manejar **+5.000 documentos** con carga instantánea.
  - Quitar la redirección forzada a `/ingreso` al abrir `/documentos` para que cualquier visitante explore los +5.000 títulos y se registre al querer descargar, eliminando además el fallback simulado `?mock=true` y escapando caracteres XML (`&`, `<`, `>`) en `descargar_docx`.
- [x] **2.3. Importador Masivo de los +5.000 Documentos (`python manage.py importar_documentos <carpeta>`):**
  - Comando CLI ([`importar_documentos.py`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/management/commands/importar_documentos.py)) para recorrer recursivamente las carpetas de documentos del equipo, inferir formato/rubro/categoría e indexarlos masivamente sin subirlos uno por uno (preparado para servir desde disco local o desde **Cloudflare R2 gratuito de 10 GB**).

### FASE 3: Onboarding Maestro (`/panel/empresas`), Vitrina Gratis, Demo + Feedback Fundador y Portal de Asientos — ✅ COMPLETADA
- [x] **3.1. Crear Módulo Maestro `/panel/empresas` (Empresas, Faenas y Trabajadores):**
  - Construir en React el CRUD completo conectado a `/api/empresas/`, `/api/centros-trabajo/` y `/api/trabajadores/` con validación de RUT Módulo 11, acceso centralizado a los carteles QR de cada empresa, barra de uso de cuotas del plan y asistente de primer ingreso en [`cliente/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/cliente/page.tsx).
- [x] **3.2. Activar Modo Vitrina Bloqueada (Plan Gratis) y Modo Demo + Feedback (Plan Fundador):**
  - En [`(dashboard)/layout.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/layout.tsx), mostrar a usuarios del Plan Gratis todas las secciones con un banner/candado interactivo hacia el Plan Fundador (`\$9.990`).
  - Crear modelo/API `FeedbackFundador` y botón flotante **"💡 Feedback Fundador: Sugerir cambio en este módulo"** para usuarios del Plan Fundador, agregando cintillo *"VERSIÓN DEMO FUNDADOR"* en vistas de impresión y aviso informativo en campos de carga de fotos/PDFs.
- [x] **3.3. Conectar el Portal Real de Administración de Asientos (4 y 8 Asientos) en [`consultora/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/consultora/page.tsx):**
  - Cambiar la validación fija de 4 cuentas hijas en [`models.py:187`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/models.py#L187) para que lea dinámicamente `plan.asientos - 1` (**4 asientos** en Corporativo `\$79.990` = 1 titular + 3 usuarios de equipo; **8 asientos** en Enterprise `\$149.990` = 1 titular + 7 usuarios de equipo).
  - Crear endpoints `GET / POST / PATCH / DELETE /api/usuarios/asientos/` y reemplazar los datos mock de `/panel/consultora` por el panel real donde el titular habilita, pausa o revoca las cuentas que ocupan sus asientos.

### FASE 4: Reparación Total de Bugs, Limpieza de Simulaciones y Cierres Legales — ✅ COMPLETADA
- [x] **4.1. Corrección de todos los bugs verificados en código:**
  - Reemplazar `API_URL` manual por `getApiUrl()` y añadir validación RUT Módulo 11 en [`participacion/[uid]/buzon/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/participacion/%5Buid%5D/buzon/page.tsx) y [`reportar/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/participacion/%5Buid%5D/reportar/page.tsx).
  - Corregir `Trabajador.ESTADO_INACTIVO` ➔ `Trabajador.ESTADO_DESVINCULADO` en [`arco.py:1575`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/backend/modulo_prevencion/arco.py#L1575) con test unitario.
  - Ocultar el botón de QR remoto roto (`404`) en [`epp-riohs/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/epp-riohs/page.tsx) (manteniendo la firma táctil presencial inmutable).
  - Persistir asistentes manuales de inmediato en [`capacitaciones/[id]/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/capacitaciones/%5Bid%5D/page.tsx) para evitar que el polling cada 4s los sobrescriba, y cambiar la cita *"D.S. 40"* por *"D.S. N° 44"* en [`firmar/[uid]/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/capacitaciones/firmar/%5Buid%5D/page.tsx).
  - Corregir enlaces `/panel/investigaciones` ➔ `/panel/accidentes` en Landing, quitar botón `✕` (`405`) en listado de accidentes, cambiar `.no-print` por `print:hidden` en [`ModalInformeVisita.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/reportes-riesgo/components/ModalInformeVisita.tsx) y añadir botón QR de reportes en `/panel/reportes-riesgo`.
- [x] **4.2. Eliminación de datos falsos ("Cero Mocks") en toda la web:**
  - Ocultar la pestaña simulada *Academia HD* (`BigBuckBunny` y diploma sin persistencia) en [`capacitaciones/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/capacitaciones/page.tsx) y parametrizar el WhatsApp comercial real.
  - Conectar [`superadmin/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/superadmin/page.tsx) y [`admin-moderador/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(dashboard)/panel/admin-moderador/page.tsx) a contadores reales de BD (usuarios, planes activos, feedback de fundadores, transacciones de pago, solicitudes y tickets ARCO).
  - Soportar lectura de `?id=` al compartir artículos en [`noticias/page.tsx`](file:///c:/Users/Ignacio/Documents/Proyectos/Proyecto-hdprevencion/frontend/src/app/(public)/noticias/page.tsx), retirar/conectar el formulario de boletín y sincerar textos de alcance Offline (`BarraConectividad` / `offline.html`).
- [x] **4.3. Cierre de los 4 detalles normativos pendientes en UI:**
  - **Ley Karin:** Botones para pasar a `INVESTIGACION_INTERNA` y cerrar en `FINALIZADA` + consulta pública *zero-PII* por código de seguimiento (además de sello visible *"Entorno Demo"* cuando la empresa pertenezca a un usuario en Plan Fundador Demo).
  - **CPHS:** Mostrar alerta de **15 días hábiles REL DT** y campo para guardar `folio_registro_rel_dt`.
  - **Contratistas:** Exigir documentos mínimos críticos (`F30` + `F30-1` + `ODI`) para marcar semáforo `🟢 AL_DIA`.
  - **Accidentes:** Habilitar cambio de estado de medidas preventivas (`PENDIENTE` ➔ `REALIZADO`) y registro de resolución de **Reanudación de Faena**.

### FASE 5: Configuración Pre-Subida a Producción y Escalado Mes 2–3
- [ ] **Antes del Deploy Mes 1:** Cargar variables reales `MP_ACCESS_TOKEN`, `MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET` y credenciales `ASTROPAY_*` en Render/Vercel; conectar bucket gratuito Cloudflare R2 (10 GB) para alojar los +5.000 documentos maestros; definir nombre definitivo de marca y completar textos `[COMPLETAR]` de privacidad.
- [ ] **Escala Mes 2–3 (financiada con Plan Fundador):** Habilitar R2/S3 para fotos de hallazgos y PDFs de contratistas, configurar SMTP transaccional (alertas 24h/72h + recuperación de contraseña), migrar PostgreSQL a plan con backups PITR y programar cron semanal de `purgar_datos_vencidos`.

