"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { authFetch, ensureAccessToken, getApiUrl, getSessionUser, parseJsonResponse } from "../utils/api";

interface LimitesPlan {
  max_copias_nube?: number;
  max_empresas?: number;
  max_faenas_por_empresa?: number;
  max_trabajadores_total?: number;
  max_trabajadores_por_empresa?: number;
  max_miper_por_empresa?: number;
  max_peligros_por_miper?: number;
  max_matriz_legal_por_empresa?: number;
  max_comites_cphs?: number;
  max_actas_cphs_anio?: number;
  max_entregas_epp_mes?: number;
  max_charlas_qr_mes?: number;
  max_firmas_por_charla?: number;
  max_hallazgos_mes?: number;
  max_fotos_hallazgos_mes?: number;
  max_inspecciones_mes?: number;
  max_accidentes_anio?: number;
  max_contratistas?: number;
  max_pdfs_contratistas?: number;
  max_empresas_karin?: number;
  max_denuncias_karin_anio?: number;
}

interface PlanInfo {
  id: number;
  nombre: string;
  codigo: string;
  descripcion_corta?: string;
  precio: string;
  periodo_descargas?: "SEMANAL" | "MENSUAL";
  limite_semanal: number;
  modo_sst?: "VITRINA" | "DEMO_FUNDADOR" | "OPERATIVO";
  es_plan_fundador?: boolean;
  disponible_hasta?: string | null;
  contratable_ahora?: boolean;
  esta_disponible_contratacion?: boolean;
  edicion_nube: boolean;
  marca_agua: boolean;
  marca_blanca: boolean;
  asientos: number;
  acceso_servicios?: boolean;
  limites?: LimitesPlan;
}

interface SuscripcionActivaInfo {
  id: number;
  plan_id: number;
  plan_nombre: string;
  plan_codigo: string;
  precio: number;
  periodo_descargas?: "SEMANAL" | "MENSUAL";
  limite_semanal: number;
  modo_sst?: "VITRINA" | "DEMO_FUNDADOR" | "OPERATIVO";
  es_plan_fundador?: boolean;
  asientos: number;
  fecha_inicio?: string;
  fecha_vencimiento?: string | null;
}

interface PasarelaEstado {
  habilitado: boolean;
  configurado_api: boolean;
  modo_prueba_local: boolean;
  nombre: string;
  medios: string;
}

interface PasarelasDisponibles {
  mercadopago: PasarelaEstado;
  astropay: PasarelaEstado;
}

type FiltroSegmento = "TODOS" | "INDIVIDUAL" | "CORPORATIVO";
type PasarelaCodigo = "MERCADOPAGO" | "ASTROPAY";

// Catálogo oficial de respaldo para garantizar renderizado inmediato incluso durante cold-start del backend
const PLANES_OFICIALES_FALLBACK: PlanInfo[] = [
  {
    id: 1,
    codigo: "basico",
    nombre: "Plan Gratis",
    descripcion_corta:
      "Explora los +5.000 documentos con 10 descargas mensuales y recorre el software SST en modo vitrina.",
    precio: "0.00",
    periodo_descargas: "MENSUAL",
    limite_semanal: 10,
    modo_sst: "VITRINA",
    es_plan_fundador: false,
    disponible_hasta: null,
    contratable_ahora: true,
    esta_disponible_contratacion: true,
    edicion_nube: false,
    marca_agua: true,
    marca_blanca: false,
    asientos: 1,
    acceso_servicios: false,
    limites: {
      max_empresas: 0,
      max_trabajadores_total: 0,
      max_peligros_por_miper: 0,
      max_entregas_epp_mes: 0,
      max_charlas_qr_mes: 0,
      max_firmas_por_charla: 0,
      max_fotos_hallazgos_mes: 0,
      max_pdfs_contratistas: 0,
    },
  },
  {
    id: 2,
    codigo: "fundador",
    nombre: "Plan Fundador",
    descripcion_corta:
      "Oferta exclusiva primeros 3 meses: 100 descargas semanales + acceso Demo Beta a módulos SST con voz directa en mejoras.",
    precio: "9990.00",
    periodo_descargas: "SEMANAL",
    limite_semanal: 100,
    modo_sst: "DEMO_FUNDADOR",
    es_plan_fundador: true,
    disponible_hasta: null,
    contratable_ahora: true,
    esta_disponible_contratacion: true,
    edicion_nube: true,
    marca_agua: true,
    marca_blanca: false,
    asientos: 1,
    acceso_servicios: false,
    limites: {
      max_empresas: 3,
      max_trabajadores_total: 30,
      max_peligros_por_miper: 15,
      max_entregas_epp_mes: 10,
      max_charlas_qr_mes: 3,
      max_firmas_por_charla: 15,
      max_fotos_hallazgos_mes: 0,
      max_pdfs_contratistas: 0,
    },
  },
  {
    id: 3,
    codigo: "profesional",
    nombre: "Plan Profesional",
    descripcion_corta:
      "Operación SST oficial para PYMEs y asesores en crecimiento con 150 descargas semanales y almacenamiento de evidencias.",
    precio: "15990.00",
    periodo_descargas: "SEMANAL",
    limite_semanal: 150,
    modo_sst: "OPERATIVO",
    es_plan_fundador: false,
    disponible_hasta: null,
    contratable_ahora: true,
    esta_disponible_contratacion: true,
    edicion_nube: true,
    marca_agua: false,
    marca_blanca: false,
    asientos: 1,
    acceso_servicios: true,
    limites: {
      max_empresas: 5,
      max_trabajadores_total: 100,
      max_peligros_por_miper: 45,
      max_entregas_epp_mes: 50,
      max_charlas_qr_mes: 12,
      max_firmas_por_charla: 35,
      max_fotos_hallazgos_mes: 25,
      max_pdfs_contratistas: 25,
    },
  },
  {
    id: 4,
    codigo: "expert",
    nombre: "Plan Expert",
    descripcion_corta:
      "Capacidad avanzada para prevencionistas senior e industrias con 250 descargas semanales y amplia cobertura multi-faena.",
    precio: "29990.00",
    periodo_descargas: "SEMANAL",
    limite_semanal: 250,
    modo_sst: "OPERATIVO",
    es_plan_fundador: false,
    disponible_hasta: null,
    contratable_ahora: true,
    esta_disponible_contratacion: true,
    edicion_nube: true,
    marca_agua: false,
    marca_blanca: false,
    asientos: 1,
    acceso_servicios: true,
    limites: {
      max_empresas: 12,
      max_trabajadores_total: 300,
      max_peligros_por_miper: 120,
      max_entregas_epp_mes: 150,
      max_charlas_qr_mes: 30,
      max_firmas_por_charla: 80,
      max_fotos_hallazgos_mes: 80,
      max_pdfs_contratistas: 80,
    },
  },
  {
    id: 5,
    codigo: "corporativo",
    nombre: "Plan Corporativo",
    descripcion_corta:
      "Diseñado para departamentos SST y consultoras: 4 asientos de equipo, Marca Blanca, 500 descargas semanales y hasta 35 empresas.",
    precio: "79990.00",
    periodo_descargas: "SEMANAL",
    limite_semanal: 500,
    modo_sst: "OPERATIVO",
    es_plan_fundador: false,
    disponible_hasta: null,
    contratable_ahora: true,
    esta_disponible_contratacion: true,
    edicion_nube: true,
    marca_agua: false,
    marca_blanca: true,
    asientos: 4,
    acceso_servicios: true,
    limites: {
      max_empresas: 35,
      max_trabajadores_total: 1000,
      max_peligros_por_miper: 300,
      max_entregas_epp_mes: 500,
      max_charlas_qr_mes: 100,
      max_firmas_por_charla: 200,
      max_fotos_hallazgos_mes: 250,
      max_pdfs_contratistas: 250,
    },
  },
  {
    id: 6,
    codigo: "enterprise",
    nombre: "Plan Enterprise",
    descripcion_corta:
      "Máxima potencia sin restricciones: 8 asientos multi-usuario, Marca Blanca y acceso 100% ilimitado a descargas y módulos SST.",
    precio: "149990.00",
    periodo_descargas: "SEMANAL",
    limite_semanal: 999999,
    modo_sst: "OPERATIVO",
    es_plan_fundador: false,
    disponible_hasta: null,
    contratable_ahora: true,
    esta_disponible_contratacion: true,
    edicion_nube: true,
    marca_agua: false,
    marca_blanca: true,
    asientos: 8,
    acceso_servicios: true,
    limites: {
      max_empresas: -1,
      max_trabajadores_total: -1,
      max_peligros_por_miper: -1,
      max_entregas_epp_mes: -1,
      max_charlas_qr_mes: -1,
      max_firmas_por_charla: -1,
      max_fotos_hallazgos_mes: -1,
      max_pdfs_contratistas: -1,
    },
  },
];

export default function PlanesView() {
  const router = useRouter();
  const [planes, setPlanes] = useState<PlanInfo[]>(PLANES_OFICIALES_FALLBACK);
  const [apiOfflineFallback, setApiOfflineFallback] = useState(false);
  const [apiErrorDetail, setApiErrorDetail] = useState<string | null>(null);
  const [currentPlan, setCurrentPlan] = useState<SuscripcionActivaInfo | null>(null);
  const [descargasUtilizadas, setDescargasUtilizadas] = useState(0);
  const [periodoActivo, setPeriodoActivo] = useState<"SEMANAL" | "MENSUAL">("MENSUAL");
  const [pasarelas, setPasarelas] = useState<PasarelasDisponibles | null>(null);
  const [filtroSegmento, setFiltroSegmento] = useState<FiltroSegmento>("TODOS");

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  // Estado del Modal de Checkout Dual (Mercado Pago + AstroPay)
  const [planCheckout, setPlanCheckout] = useState<PlanInfo | null>(null);
  const [pasarelaElegida, setPasarelaElegida] = useState<PasarelaCodigo>("MERCADOPAGO");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [ordenSimuladaUuid, setOrdenSimuladaUuid] = useState<string | null>(null);

  const fetchPlanesYUsuario = useCallback(async () => {
    setLoading(true);
    try {
      const [resPlanes, resPasarelas] = await Promise.all([
        fetch(getApiUrl("/api/planes/")),
        fetch(getApiUrl("/api/pagos/pasarelas/")).catch(() => null),
      ]);

      if (!resPlanes.ok) {
        await parseJsonResponse(resPlanes);
        throw new Error(`El servidor respondió con estado HTTP ${resPlanes.status}.`);
      }

      const rawPlanes = await parseJsonResponse<PlanInfo[] | { results?: PlanInfo[] }>(resPlanes);
      const listaPlanes = Array.isArray(rawPlanes)
        ? rawPlanes
        : Array.isArray(rawPlanes?.results)
        ? rawPlanes.results
        : [];

      if (listaPlanes.length > 0) {
        setPlanes(listaPlanes);
        setApiOfflineFallback(false);
        setApiErrorDetail(null);
      } else {
        setPlanes(PLANES_OFICIALES_FALLBACK);
        setApiOfflineFallback(true);
        setApiErrorDetail("El catálogo remoto aún no devolvió planes activos; mostrando catálogo oficial.");
      }

      if (resPasarelas && resPasarelas.ok) {
        const dataPasarelas = await parseJsonResponse<PasarelasDisponibles>(resPasarelas).catch(
          () => null
        );
        if (dataPasarelas) setPasarelas(dataPasarelas);
      }

      const sessionUser = await getSessionUser();
      if (sessionUser) {
        const resUser = await authFetch(getApiUrl("/api/usuarios/perfil/"), {
          ...({ redirectOnFail: false } as Record<string, unknown>),
        });
        if (resUser.ok) {
          const dataUser = await resUser.json();
          setCurrentPlan(dataUser.suscripcion_activa || null);
          if (dataUser.contador_descargas) {
            setDescargasUtilizadas(
              dataUser.contador_descargas.descargas_utilizadas ??
                dataUser.contador_descargas.descargas_semanales ??
                0
            );
            setPeriodoActivo(
              dataUser.contador_descargas.periodo ||
                dataUser.suscripcion_activa?.periodo_descargas ||
                "MENSUAL"
            );
          }
        }
      }
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "No fue posible conectar con el servidor de suscripciones.";
      console.warn("[PlanesView] Mostrando catálogo oficial de respaldo:", msg);
      setPlanes(PLANES_OFICIALES_FALLBACK);
      setApiOfflineFallback(true);
      setApiErrorDetail(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlanesYUsuario();
  }, [fetchPlanesYUsuario]);

  // Verificar retorno desde Mercado Pago o AstroPay (?tx=UUID)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const txUuid = params.get("tx");
    if (!txUuid) return;

    const consultarEstadoTx = async () => {
      const token = await ensureAccessToken();
      if (!token) return;
      try {
        const res = await authFetch(getApiUrl(`/api/pagos/transaccion/${txUuid}/`));
        if (!res.ok) return;
        const tx = await res.json();
        if (tx.estado === "APROBADA") {
          setMessage({
            type: "success",
            text: `¡Pago confirmado vía ${tx.pasarela}! Tu ${tx.plan_nombre} ya se encuentra activo por 30 días.`,
          });
          window.dispatchEvent(new Event("userPlanChanged"));
          await fetchPlanesYUsuario();
        } else if (tx.estado === "PENDIENTE") {
          setMessage({
            type: "info",
            text: `Tu pago en ${tx.pasarela} está en validación. Apenas se confirme el webhook se activará tu ${tx.plan_nombre}.`,
          });
        } else {
          setMessage({
            type: "error",
            text: `La transacción en ${tx.pasarela} no fue completada (${tx.estado}). Puedes intentarlo nuevamente.`,
          });
        }
      } catch {
        // Silencioso en verificación de retorno
      }
    };

    consultarEstadoTx();
  }, [fetchPlanesYUsuario]);

  const handleSeleccionarPlan = async (plan: PlanInfo) => {
    setMessage(null);

    if (apiOfflineFallback) {
      setActionLoading(plan.codigo);
      try {
        const resPing = await fetch(getApiUrl("/api/planes/"));
        if (!resPing.ok) throw new Error(`HTTP ${resPing.status}`);
        const dataPing = await parseJsonResponse<PlanInfo[]>(resPing);
        if (Array.isArray(dataPing) && dataPing.length > 0) {
          setPlanes(dataPing);
          setApiOfflineFallback(false);
          setApiErrorDetail(null);
        }
      } catch {
        setActionLoading(null);
        setMessage({
          type: "error",
          text: "El servidor backend aún no responde. Si estás en local, inicia el backend en el puerto 8000; si estás en producción, espera unos segundos mientras despierta el servidor y presiona «Reintentar conexión».",
        });
        return;
      }
      setActionLoading(null);
    }

    const token = await ensureAccessToken();
    if (!token) {
      router.push(`/ingreso?next=/panel/planes`);
      return;
    }

    const precioNum = parseFloat(plan.precio);

    // Si elige volver al Plan Gratis ($0)
    if (precioNum <= 0) {
      if (
        currentPlan &&
        currentPlan.precio > 0 &&
        !window.confirm(
          `¿Confirmas cancelar tu ${currentPlan.plan_nombre} actual y volver al Plan Gratis (10 descargas mensuales y modo vitrina)?`
        )
      ) {
        return;
      }

      setActionLoading(plan.codigo);
      try {
        const res = await authFetch(getApiUrl("/api/usuarios/cambiar-plan/"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan_codigo: plan.codigo }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "No se pudo actualizar el plan.");
        setMessage({ type: "success", text: data.message || "Has pasado al Plan Gratis." });
        window.dispatchEvent(new Event("userPlanChanged"));
        await fetchPlanesYUsuario();
      } catch (err: unknown) {
        setMessage({
          type: "error",
          text: err instanceof Error ? err.message : "Error al cambiar de plan.",
        });
      } finally {
        setActionLoading(null);
      }
      return;
    }

    // Planes de pago: abrir Modal de Checkout Dual (Mercado Pago / AstroPay)
    setOrdenSimuladaUuid(null);
    setPasarelaElegida("MERCADOPAGO");
    setPlanCheckout(plan);
  };

  const handleIniciarCheckout = async () => {
    if (!planCheckout) return;
    setCheckoutLoading(true);
    setMessage(null);
    try {
      const res = await authFetch(getApiUrl("/api/pagos/crear-checkout/"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan_codigo: planCheckout.codigo,
          pasarela: pasarelaElegida,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No fue posible iniciar el proceso de pago.");
      }

      if (data.simulacion_local) {
        setOrdenSimuladaUuid(data.uuid);
        return;
      }

      if (data.checkout_url) {
        window.location.href = data.checkout_url;
      }
    } catch (err: unknown) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Error al conectar con la pasarela de pago.",
      });
      setPlanCheckout(null);
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleConfirmarSimulacionLocal = async () => {
    if (!ordenSimuladaUuid) return;
    setCheckoutLoading(true);
    try {
      const res = await authFetch(getApiUrl("/api/pagos/simular-confirmacion/"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tx_uuid: ordenSimuladaUuid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo confirmar el pago de prueba.");

      setPlanCheckout(null);
      setOrdenSimuladaUuid(null);
      setMessage({
        type: "success",
        text: data.message || "¡Suscripción activada con éxito por 30 días!",
      });
      window.dispatchEvent(new Event("userPlanChanged"));
      await fetchPlanesYUsuario();
    } catch (err: unknown) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Error en confirmación local.",
      });
    } finally {
      setCheckoutLoading(false);
    }
  };

  const formatPrecio = (precio: string | number) => {
    const val = typeof precio === "string" ? parseFloat(precio) : precio;
    if (val === 0) return "Gratis";
    return `$${val.toLocaleString("es-CL")}`;
  };

  const formatCupoDescargas = (plan: PlanInfo) => {
    if (plan.limite_semanal >= 999999) return "Descargas ilimitadas (+5.000 docs)";
    const periodoTxt = plan.periodo_descargas === "MENSUAL" ? "mensuales" : "semanales";
    return `${plan.limite_semanal} descargas ${periodoTxt}`;
  };

  const formatTope = (valor: number | undefined, singular: string, plural: string) => {
    if (valor === undefined) return null;
    if (valor === -1) return `${plural} ilimitados`;
    if (valor === 0) return `Sin ${plural.toLowerCase()}`;
    return `Hasta ${valor.toLocaleString("es-CL")} ${valor === 1 ? singular : plural}`;
  };

  const planesFiltrados = planes.filter((p) => {
    if (filtroSegmento === "INDIVIDUAL") return p.asientos === 1;
    if (filtroSegmento === "CORPORATIVO") return p.asientos > 1;
    return true;
  });

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 space-y-4">
        <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-slate-500 dark:text-slate-400 text-sm font-semibold">
          Cargando planes y pasarelas de suscripción...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Cabecera / Banner Comercial + Destaque Plan Fundador */}
      <div className="bg-slate-900 text-white p-8 rounded-3xl shadow-xl border border-slate-800 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-orange-600/15 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 bg-orange-600/20 text-orange-400 border border-orange-500/30 text-xs font-bold px-3 py-1 rounded-full">
              🌟 Ventana de Lanzamiento: Plan Fundador disponible solo por 3 meses
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight">Planes y Suscripciones</h1>
            <p className="text-slate-300 text-sm leading-relaxed">
              Accede a nuestra biblioteca de <strong>+5.000 documentos SST chilenos</strong> y escala a la
              gestión normativa D.S. N° 44, Ley Karin y multi-asiento según el tamaño de tu operación.
              Pagos seguros por 30 días vía <strong>Mercado Pago</strong> y <strong>AstroPay</strong>.
            </p>
          </div>

          {/* Filtro rápido por segmento */}
          <div className="inline-flex bg-slate-950/80 p-1.5 rounded-2xl border border-slate-800 self-start">
            {(
              [
                { id: "TODOS", label: `Todos (${planes.length})` },
                { id: "INDIVIDUAL", label: "Individual (1 Asiento)" },
                { id: "CORPORATIVO", label: "Equipos (4 y 8 Asientos)" },
              ] as { id: FiltroSegmento; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFiltroSegmento(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filtroSegmento === tab.id
                    ? "bg-orange-600 text-white shadow-md"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Aviso de respaldo cuando el backend está despertando o desconectado */}
      {apiOfflineFallback && (
        <div className="p-4 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs max-w-4xl mx-auto shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="space-y-0.5 text-center sm:text-left">
            <p className="font-extrabold">
              ⚡ Catálogo oficial cargado en modo vista previa (sin conexión en vivo con la API)
            </p>
            <p className="text-amber-700 dark:text-amber-400/90">
              {apiErrorDetail
                ? `Detalle técnico: ${apiErrorDetail}`
                : "El servidor backend puede estar iniciando o apagado temporalmente. Para contratar un plan necesitas conexión activa con el servidor."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchPlanesYUsuario()}
            className="px-4 py-2 rounded-xl text-xs font-extrabold bg-amber-600 hover:bg-amber-700 text-white shrink-0 cursor-pointer transition-colors"
          >
            🔄 Reintentar conexión
          </button>
        </div>
      )}

      {/* Alertas de estado */}
      {message && (
        <div
          className={`p-4 rounded-2xl border text-sm font-semibold text-center max-w-2xl mx-auto shadow-md ${
            message.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
              : message.type === "info"
              ? "bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800"
              : "bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Resumen del Plan Activo del Usuario */}
      {currentPlan && (
        <div className="bg-white dark:bg-slate-950 p-6 rounded-3xl shadow-md border border-slate-200 dark:border-slate-800 max-w-5xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="space-y-1.5 text-center md:text-left">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
              Tu suscripción activa
            </p>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                {currentPlan.plan_nombre}
              </h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                Activo
              </span>
              {currentPlan.es_plan_fundador && (
                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300">
                  🌟 Miembro Fundador
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {currentPlan.fecha_vencimiento
                ? `Vigencia actual hasta el ${new Date(currentPlan.fecha_vencimiento).toLocaleDateString("es-CL")}`
                : "Plan gratuito sin fecha de caducidad"}{" "}
              ·{" "}
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {currentPlan.asientos === 1
                  ? "1 asiento individual"
                  : `${currentPlan.asientos} asientos corporativos`}
              </span>
            </p>
          </div>

          {/* Barra de progreso de descargas (Mensual en Gratis vs Semanal en Pagos) */}
          <div className="w-full md:w-80 space-y-2">
            <div className="flex justify-between text-xs font-bold">
              <span className="text-slate-500 dark:text-slate-400">
                Cupo {periodoActivo === "MENSUAL" ? "Mensual" : "Semanal"}
              </span>
              <span className="text-orange-600 dark:text-orange-400">
                {currentPlan.limite_semanal >= 999999
                  ? `${descargasUtilizadas} descargados (Ilimitado)`
                  : `${descargasUtilizadas} de ${currentPlan.limite_semanal}`}
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-900 rounded-full h-3 overflow-hidden border border-slate-200 dark:border-slate-800">
              <div
                className="bg-orange-500 h-full rounded-full transition-all duration-500"
                style={{
                  width: `${
                    currentPlan.limite_semanal >= 999999
                      ? 5
                      : Math.min(100, (descargasUtilizadas / Math.max(1, currentPlan.limite_semanal)) * 100)
                  }%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Grilla de los 6 Planes */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 max-w-7xl mx-auto pt-2">
        {planesFiltrados.map((plan) => {
          const isActive = currentPlan?.plan_codigo === plan.codigo;
          const esFundador = Boolean(plan.es_plan_fundador);
          const esEnterprise = plan.codigo === "enterprise";
          const disponible = plan.esta_disponible_contratacion ?? plan.contratable_ahora ?? true;
          const lim = plan.limites || {};
          const precioVal = parseFloat(plan.precio);

          return (
            <div
              key={plan.id}
              className={`relative p-6 rounded-3xl shadow-xl border flex flex-col justify-between transition-all duration-300 ${
                isActive
                  ? "bg-white dark:bg-slate-950 border-emerald-500 ring-2 ring-emerald-500"
                  : esFundador
                  ? "bg-gradient-to-br from-orange-50 via-white to-amber-50/40 dark:from-orange-950/25 dark:via-slate-950 dark:to-amber-950/15 border-orange-500 ring-2 ring-orange-500/70"
                  : esEnterprise
                  ? "bg-gradient-to-br from-slate-900 to-slate-950 text-white border-amber-500/50"
                  : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800"
              }`}
            >
              {/* Cinta destacada superior */}
              {isActive ? (
                <div className="absolute -top-3 right-6 bg-emerald-600 text-white font-bold text-[10px] px-3 py-1 rounded-full uppercase tracking-wider shadow-md">
                  Tu Plan Actual
                </div>
              ) : esFundador ? (
                <div className="absolute -top-3 right-6 bg-gradient-to-r from-orange-600 to-amber-500 text-white font-extrabold text-[10px] px-3.5 py-1 rounded-full uppercase tracking-wider shadow-md">
                  🌟 Oferta 3 Primeros Meses
                </div>
              ) : esEnterprise ? (
                <div className="absolute -top-3 right-6 bg-amber-500 text-slate-950 font-extrabold text-[10px] px-3 py-1 rounded-full uppercase tracking-wider shadow-md">
                  Todo Ilimitado · 8 Asientos
                </div>
              ) : null}

              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                      esEnterprise
                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                        : esFundador
                        ? "bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300"
                        : plan.asientos > 1
                        ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {plan.asientos === 1 ? "Individual · 1 Asiento" : `Equipo · ${plan.asientos} Asientos`}
                  </span>

                  {plan.marca_blanca && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                      Marca Blanca
                    </span>
                  )}
                </div>

                <div>
                  <h3
                    className={`text-xl font-extrabold leading-tight ${
                      esEnterprise ? "text-white" : "text-slate-900 dark:text-white"
                    }`}
                  >
                    {plan.nombre}
                  </h3>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span
                      className={`text-3xl font-black ${
                        esEnterprise ? "text-amber-400" : "text-slate-900 dark:text-white"
                      }`}
                    >
                      {formatPrecio(plan.precio)}
                    </span>
                    {precioVal > 0 && (
                      <span className={`text-xs font-semibold ${esEnterprise ? "text-slate-400" : "text-slate-500"}`}>
                        CLP / mes
                      </span>
                    )}
                  </div>
                  {plan.descripcion_corta && (
                    <p
                      className={`text-xs mt-2 leading-relaxed ${
                        esEnterprise ? "text-slate-300" : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {plan.descripcion_corta}
                    </p>
                  )}
                </div>

                {/* Lista real de cuotas y beneficios */}
                <ul
                  className={`space-y-2 pt-4 text-xs border-t ${
                    esEnterprise
                      ? "border-slate-800 text-slate-200"
                      : "border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <li className="flex items-start gap-2">
                    <span className="text-orange-500 font-bold">✔</span>
                    <span className="font-bold">{formatCupoDescargas(plan)}</span>
                  </li>

                  <li className="flex items-start gap-2">
                    <span className="text-orange-500 font-bold">✔</span>
                    <span>
                      {plan.modo_sst === "VITRINA"
                        ? "Panel SST en Modo Vitrina (vista previa bloqueada)"
                        : plan.modo_sst === "DEMO_FUNDADOR"
                        ? "Acceso Demo Beta SST + Canal directo de recomendaciones"
                        : esEnterprise
                        ? "Todos los módulos SST 100% desbloqueados e ilimitados"
                        : "Software SST D.S. N° 44 + Ley Karin operativo oficial"}
                    </span>
                  </li>

                  {plan.modo_sst !== "VITRINA" && (
                    <>
                      <li className="flex items-start gap-2">
                        <span className="text-orange-500 font-bold">✔</span>
                        <span>
                          {lim.max_empresas === -1
                            ? "Empresas, faenas y trabajadores ilimitados"
                            : `${formatTope(lim.max_empresas, "empresa", "empresas")} · ${formatTope(
                                lim.max_trabajadores_total,
                                "trabajador",
                                "trabajadores"
                              )}`}
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-orange-500 font-bold">✔</span>
                        <span>
                          {lim.max_peligros_por_miper === -1
                            ? "Matrices MIPER 5x5, Matriz Legal y CPHS ilimitados"
                            : `MIPER hasta ${lim.max_peligros_por_miper} peligros · ${lim.max_entregas_epp_mes} entregas EPP/mes`}
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-orange-500 font-bold">✔</span>
                        <span>
                          {lim.max_charlas_qr_mes === -1
                            ? "Charlas QR, accidentes, contratistas y Ley Karin ilimitados"
                            : `${lim.max_charlas_qr_mes} charlas QR/mes (máx. ${lim.max_firmas_por_charla} firmas c/u)`}
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span
                          className={
                            (lim.max_fotos_hallazgos_mes ?? 0) !== 0
                              ? "text-orange-500 font-bold"
                              : "text-slate-400 font-bold"
                          }
                        >
                          {(lim.max_fotos_hallazgos_mes ?? 0) !== 0 ? "✔" : "•"}
                        </span>
                        <span>
                          {lim.max_fotos_hallazgos_mes === -1
                            ? "Almacenamiento ilimitado de fotos y PDFs F30/F30-1"
                            : (lim.max_fotos_hallazgos_mes ?? 0) > 0
                            ? `Hasta ${lim.max_fotos_hallazgos_mes} fotos/mes y ${lim.max_pdfs_contratistas} PDFs F30`
                            : "Modo Demo ligero (sin carga de fotos/PDFs en servidor)"}
                        </span>
                      </li>
                    </>
                  )}

                  {plan.asientos > 1 && (
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-500 font-bold">✔</span>
                      <span className="font-semibold">
                        Portal de Administración para {plan.asientos} asientos de equipo
                      </span>
                    </li>
                  )}
                </ul>
              </div>

              {/* Botón de Acción */}
              <div
                className={`pt-5 mt-6 border-t ${
                  esEnterprise ? "border-slate-800" : "border-slate-100 dark:border-slate-800"
                }`}
              >
                {esFundador && plan.disponible_hasta && (
                  <p className="text-[11px] text-center font-semibold text-orange-600 dark:text-orange-400 mb-2.5">
                    ⏳ Oferta abierta hasta el{" "}
                    {new Date(plan.disponible_hasta).toLocaleDateString("es-CL")}
                  </p>
                )}

                <button
                  onClick={() => !isActive && disponible && handleSeleccionarPlan(plan)}
                  disabled={isActive || !disponible || actionLoading !== null}
                  className={`w-full font-bold py-3 px-4 rounded-2xl text-xs transition-all text-center ${
                    isActive
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-default"
                      : !disponible
                      ? "bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed"
                      : esFundador
                      ? "bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white shadow-lg shadow-orange-600/25 cursor-pointer"
                      : esEnterprise
                      ? "bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg cursor-pointer"
                      : precioVal === 0
                      ? "bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                      : "bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-900 cursor-pointer"
                  }`}
                >
                  {actionLoading === plan.codigo
                    ? "Procesando..."
                    : isActive
                    ? "Plan Actual Activo"
                    : !disponible
                    ? "Próximamente Disponible"
                    : precioVal === 0
                    ? "Usar Plan Gratis"
                    : esFundador
                    ? `Contratar Plan Fundador (${formatPrecio(plan.precio)})`
                    : `Contratar ${plan.nombre}`}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL DE CHECKOUT DUAL: MERCADO PAGO CHILE + ASTROPAY */}
      {planCheckout && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 md:p-8 shadow-2xl space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                  Suscripción Mensual (30 Días)
                </span>
                <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">
                  {planCheckout.nombre}
                </h3>
              </div>
              <button
                onClick={() => {
                  setPlanCheckout(null);
                  setOrdenSimuladaUuid(null);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Resumen de cobro */}
            <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Total a pagar hoy
                </p>
                <p className="text-xs text-slate-400">
                  {formatCupoDescargas(planCheckout)} · {planCheckout.asientos}{" "}
                  {planCheckout.asientos === 1 ? "asiento" : "asientos"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-black text-slate-900 dark:text-white">
                  {formatPrecio(planCheckout.precio)} <span className="text-xs font-bold">CLP</span>
                </p>
              </div>
            </div>

            {!ordenSimuladaUuid ? (
              <>
                <div className="space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Selecciona tu medio de pago seguro:
                  </p>

                  {/* Opción 1: Mercado Pago Chile */}
                  <button
                    type="button"
                    onClick={() => setPasarelaElegida("MERCADOPAGO")}
                    className={`w-full text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      pasarelaElegida === "MERCADOPAGO"
                        ? "border-sky-500 bg-sky-50/60 dark:bg-sky-950/25"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                          💳 Mercado Pago Chile
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300">
                          Recomendado en Chile
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {pasarelas?.mercadopago?.medios ||
                          "CuentaRUT, Redcompra Débito, Tarjetas de Crédito y Saldo Mercado Pago"}
                      </p>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        pasarelaElegida === "MERCADOPAGO"
                          ? "border-sky-500 bg-sky-500 text-white"
                          : "border-slate-300 dark:border-slate-700"
                      }`}
                    >
                      {pasarelaElegida === "MERCADOPAGO" && <span className="text-[10px]">✓</span>}
                    </div>
                  </button>

                  {/* Opción 2: AstroPay */}
                  {(!pasarelas || pasarelas.astropay.habilitado) && (
                    <button
                      type="button"
                      onClick={() => setPasarelaElegida("ASTROPAY")}
                      className={`w-full text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        pasarelaElegida === "ASTROPAY"
                          ? "border-orange-500 bg-orange-50/60 dark:bg-orange-950/25"
                          : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                      }`}
                    >
                      <div className="space-y-0.5">
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white block">
                          🌐 AstroPay
                        </span>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {pasarelas?.astropay?.medios ||
                            "Billetera AstroPay, tarjetas y métodos de pago locales/internacionales"}
                        </p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          pasarelaElegida === "ASTROPAY"
                            ? "border-orange-500 bg-orange-500 text-white"
                            : "border-slate-300 dark:border-slate-700"
                        }`}
                      >
                        {pasarelaElegida === "ASTROPAY" && <span className="text-[10px]">✓</span>}
                      </div>
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setPlanCheckout(null)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleIniciarCheckout}
                    disabled={checkoutLoading}
                    className="px-6 py-3 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white shadow-lg shadow-orange-600/25 disabled:opacity-50 cursor-pointer"
                  >
                    {checkoutLoading
                      ? "Conectando con pasarela..."
                      : `Ir a pagar con ${pasarelaElegida === "MERCADOPAGO" ? "Mercado Pago" : "AstroPay"} →`}
                  </button>
                </div>
              </>
            ) : (
              /* Confirmación de entorno de desarrollo local cuando aún no se cargan las llaves en .env */
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-2xl p-4 space-y-4">
                <div className="space-y-1">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    🧪 Modo Prueba Local (Desarrollo)
                  </span>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    La orden en <strong>{pasarelaElegida}</strong> fue creada correctamente. Como aún no
                    se han cargado las credenciales productivas en <code>.env</code>, puedes simular la
                    confirmación del Webhook aquí para probar la activación de 30 días del{" "}
                    <strong>{planCheckout.nombre}</strong>.
                  </p>
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setOrdenSimuladaUuid(null);
                      setPlanCheckout(null);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    Cerrar
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmarSimulacionLocal}
                    disabled={checkoutLoading}
                    className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md cursor-pointer"
                  >
                    {checkoutLoading ? "Activando..." : "✓ Simular Pago Aprobado (30 días)"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
