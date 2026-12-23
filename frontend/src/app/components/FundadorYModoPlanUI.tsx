"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserProfile } from "../hooks/useAuth";
import { authFetch, getApiUrl, parseJsonResponse } from "../utils/api";

interface FeedbackItem {
  id: number;
  modulo_ruta: string;
  tipo: string;
  tipo_display: string;
  prioridad_percibida: string;
  prioridad_display: string;
  mensaje: string;
  estado: "RECIBIDO" | "EN_EVALUACION" | "PLANIFICADO" | "IMPLEMENTADO";
  estado_display: string;
  respuesta_equipo: string;
  fecha_creacion: string;
}

const NOMBRES_MODULOS: Record<string, string> = {
  "/panel/cliente": "Resumen General SST",
  "/panel/empresas": "Empresas, Faenas y Nómina",
  "/panel/matriz-legal": "Matriz Legal D.S. N° 44",
  "/panel/matriz-riesgos": "Matriz de Riesgos (MIPER 5x5)",
  "/panel/comite-paritario": "Comité Paritario (CPHS)",
  "/panel/epp-riohs": "Entrega EPP y RIOHS",
  "/panel/reportes-riesgo": "Reportes QR y Hallazgos",
  "/panel/inspecciones": "Checklists e Inspecciones",
  "/panel/capacitaciones": "Capacitaciones y Charlas PAC",
  "/panel/accidentes": "Investigación de Accidentes",
  "/panel/contratistas": "Contratistas (Ley 20.123)",
  "/panel/buzon-digital": "Canal Ley Karin y Buzón",
  "/panel/consultora": "Portal de Asientos Corporativos",
};

const RUTAS_SIN_CANDADO_VITRINA = [
  "/panel/planes",
  "/panel/perfil",
  "/panel/superadmin",
  "/panel/admin-moderador",
  "/panel/servicios",
];

function resolverNombreModulo(pathname: string | null): string {
  if (!pathname) return "Panel SST";
  for (const [prefijo, etiqueta] of Object.entries(NOMBRES_MODULOS)) {
    if (pathname === prefijo || pathname.startsWith(`${prefijo}/`)) {
      return etiqueta;
    }
  }
  return pathname;
}

export function FundadorYModoPlanUI({
  user,
  pathname,
}: {
  user: UserProfile | null;
  pathname: string | null;
}) {
  const [openModal, setOpenModal] = useState(false);
  const [tipo, setTipo] = useState("MEJORA_UX");
  const [prioridad, setPrioridad] = useState("MEDIA");
  const [mensaje, setMensaje] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [alerta, setAlerta] = useState<{ ok: boolean; texto: string } | null>(null);
  const [historial, setHistorial] = useState<FeedbackItem[]>([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);

  const sub = user?.suscripcion_activa;
  const esStaff = Boolean(user?.is_superuser || user?.is_staff);
  const esModoVitrina =
    !esStaff && (!sub || sub.modo_sst === "VITRINA" || sub.plan_codigo === "basico");
  const esModoFundador =
    !esStaff && Boolean(sub?.es_plan_fundador || sub?.modo_sst === "DEMO_FUNDADOR");

  const mostrarBannerEnRuta =
    Boolean(pathname) &&
    !RUTAS_SIN_CANDADO_VITRINA.some(
      (r) => pathname === r || (pathname ? pathname.startsWith(`${r}/`) : false)
    );

  const cargarHistorial = useCallback(async () => {
    if (!esModoFundador) return;
    setCargandoHistorial(true);
    try {
      const res = await authFetch(getApiUrl("/api/feedback-fundador/"));
      if (res.ok) {
        const data = await res.json();
        setHistorial(Array.isArray(data) ? data : data.results || []);
      }
    } catch {
      // Silencioso
    } finally {
      setCargandoHistorial(false);
    }
  }, [esModoFundador]);

  useEffect(() => {
    if (openModal && esModoFundador) {
      void cargarHistorial();
    }
  }, [openModal, esModoFundador, cargarHistorial]);

  const enviarFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mensaje.trim()) return;
    setEnviando(true);
    setAlerta(null);
    try {
      const res = await authFetch(getApiUrl("/api/feedback-fundador/"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modulo_ruta: pathname || "/panel",
          tipo,
          prioridad_percibida: prioridad,
          mensaje: mensaje.trim(),
        }),
      });
      const data = await parseJsonResponse<Record<string, unknown>>(res);
      if (!res.ok) {
        throw new Error((data?.detail as string) || "No se pudo registrar tu recomendación.");
      }
      setMensaje("");
      setAlerta({
        ok: true,
        texto: "¡Gracias! Tu recomendación de Miembro Fundador fue enviada directo a la hoja de ruta.",
      });
      await cargarHistorial();
    } catch (err: unknown) {
      setAlerta({
        ok: false,
        texto: err instanceof Error ? err.message : "Error al enviar recomendación.",
      });
    } finally {
      setEnviando(false);
    }
  };

  if (!user || esStaff) return null;

  const nombreModulo = resolverNombreModulo(pathname);

  return (
    <>
      {/* 1. MODO VITRINA BLOQUEADA (PLAN GRATIS $0) */}
      {esModoVitrina && mostrarBannerEnRuta && (
        <div className="mb-6 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-orange-950/90 border border-orange-500/40 p-4 sm:p-5 shadow-lg text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
          <div className="space-y-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/40">
                🔒 Modo Vitrina (Vista Previa)
              </span>
              <span className="text-xs text-slate-300 font-semibold">
                Módulo: <strong>{nombreModulo}</strong>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Con tu <strong>Plan Gratis ($0)</strong> tienes <strong>10 descargas mensuales</strong> en
              la biblioteca de +5.000 documentos y puedes recorrer todas las pantallas del software SST.
              Para crear empresas, matrices y registros interactivos, activa el{" "}
              <strong className="text-orange-300">Plan Fundador ($9.990/mes, oferta primeros 3 meses)</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/documentos"
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
            >
              📂 Ir a +5.000 Docs
            </Link>
            <Link
              href="/panel/planes"
              className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white shadow-md shadow-orange-600/20 transition-all"
            >
              🌟 Desbloquear con Plan Fundador ($9.990) →
            </Link>
          </div>
        </div>
      )}

      {/* 2. MODO DEMO + SELLO IMPRESIÓN + FEEDBACK (PLAN FUNDADOR $9.990) */}
      {esModoFundador && (
        <>
          {/* Cintillo oficial exclusivo para impresión física / PDF (@media print) */}
          <div className="hidden print:block mb-4 p-3 border-2 border-amber-600 bg-amber-50 text-amber-950 text-center rounded-lg">
            <p className="text-xs font-black uppercase tracking-widest">
              VERSIÓN DEMO FUNDADOR — DOCUMENTO EMITIDO EN ENTORNO DE PRUEBA BETA
            </p>
            <p className="text-[10px] font-semibold mt-0.5">
              Para emitir informes oficiales sin sello Demo y habilitar respaldo de evidencias en nube, actualiza al Plan Profesional o superior.
            </p>
          </div>

          {/* Barra superior compacta en pantalla */}
          {mostrarBannerEnRuta && (
            <div className="mb-5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
              <div className="text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center gap-2">
                <span className="font-black bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 rounded-full text-[11px]">
                  🌟 Miembro Fundador · Entorno Demo Beta
                </span>
                <span>
                  Estás probando <strong>{nombreModulo}</strong> con cuotas Demo y 100 descargas/semana.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAlerta(null);
                  setOpenModal(true);
                }}
                className="shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-amber-600 hover:bg-amber-700 text-white shadow-sm cursor-pointer transition-colors"
              >
                💡 Sugerir cambio en este módulo
              </button>
            </div>
          )}

          {/* Botón flotante permanente para Miembros Fundadores */}
          <button
            type="button"
            onClick={() => {
              setAlerta(null);
              setOpenModal(true);
            }}
            className="fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-full bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white text-xs font-extrabold shadow-xl shadow-orange-600/30 flex items-center gap-2 cursor-pointer transition-transform hover:scale-105 print:hidden"
          >
            <span>💡</span>
            <span>Feedback Fundador</span>
          </button>

          {/* Modal de Co-Diseño y Recomendaciones de Fundador */}
          {openModal && (
            <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 print:hidden">
              <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 md:p-7 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      🌟 Canal Exclusivo Plan Fundador
                    </span>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                      Sugerir mejora en: {nombreModulo}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenModal(false)}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-white text-lg font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                {alerta && (
                  <div
                    className={`p-3 rounded-xl text-xs font-semibold border ${
                      alerta.ok
                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                        : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800"
                    }`}
                  >
                    {alerta.texto}
                  </div>
                )}

                <form onSubmit={enviarFeedback} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Tipo de Recomendación
                      </label>
                      <select
                        value={tipo}
                        onChange={(e) => setTipo(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                      >
                        <option value="MEJORA_UX">Mejora de Interfaz / Usabilidad</option>
                        <option value="NUEVA_FUNCION">Nueva Funcionalidad Normativa</option>
                        <option value="AJUSTE_FORMATO">Ajuste en Formato / Reporte</option>
                        <option value="BUG_DETALLE">Detalle Técnico / Corrección</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Prioridad para tu operación
                      </label>
                      <select
                        value={prioridad}
                        onChange={(e) => setPrioridad(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                      >
                        <option value="ALTA">Alta para mi trabajo diario</option>
                        <option value="MEDIA">Media</option>
                        <option value="BAJA">Baja / Idea futura</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      ¿Qué te gustaría mejorar o agregar en este módulo? *
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={mensaje}
                      onChange={(e) => setMensaje(e.target.value)}
                      placeholder="Cuéntanos qué campo, flujo o formato haría más rápido tu trabajo en terreno o ante fiscalizaciones..."
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs resize-none leading-relaxed"
                    />
                  </div>

                  <div className="flex justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setOpenModal(false)}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Cerrar
                    </button>
                    <button
                      type="submit"
                      disabled={enviando || !mensaje.trim()}
                      className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white shadow-md disabled:opacity-50 cursor-pointer"
                    >
                      {enviando ? "Enviando..." : "Enviar Recomendación →"}
                    </button>
                  </div>
                </form>

                {/* Historial de recomendaciones enviadas por el fundador */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Tus recomendaciones enviadas ({historial.length})
                  </p>
                  {cargandoHistorial ? (
                    <p className="text-xs text-slate-500">Cargando tus envíos...</p>
                  ) : historial.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Aún no has enviado sugerencias. Tu opinión define las próximas mejoras del sistema.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                      {historial.slice(0, 6).map((item) => (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              {item.tipo_display}
                            </span>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300">
                              {item.estado_display}
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 line-clamp-2">
                            {item.mensaje}
                          </p>
                          {item.respuesta_equipo && (
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold pt-1">
                              Respuesta equipo: {item.respuesta_equipo}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
