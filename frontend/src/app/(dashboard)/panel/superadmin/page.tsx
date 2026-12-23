"use client";

import { useCallback, useEffect, useState } from "react";
import { authFetch, getAdminUrl, getApiUrl, getTokenPayload } from "../../../utils/api";

interface UsuarioReciente {
  id: number;
  username: string;
  email: string;
  is_superuser: boolean;
  is_staff: boolean;
  tipo_usuario: string;
  es_asiento_hijo: boolean;
  plan_nombre: string;
  date_joined: string;
}

interface FeedbackReciente {
  id: number;
  usuario_username: string;
  modulo_ruta: string;
  tipo_display: string;
  prioridad_percibida: string;
  mensaje: string;
  estado: string;
  estado_display: string;
  fecha_creacion: string;
}

interface MetricasSuperadmin {
  contenido: {
    total_plantillas: number;
    noticias_publicadas: number;
    feedbacks_fundador_total: number;
    feedbacks_fundador_pendientes: number;
    ultimos_feedbacks: FeedbackReciente[];
    contactos_sin_leer: number;
    solicitudes_capacitacion_pendientes: number;
    solicitudes_arco_pendientes: number;
  };
  negocio?: {
    mrr_estimado_clp: number;
    ingresos_aprobados_30d_clp: number;
    total_usuarios: number;
    usuarios_activos_30d: number;
    suscripciones_pagas_activas: number;
    suscripciones_corporativas: number;
    distribucion_planes: Record<string, number>;
    motor_bd: string;
    ultimos_usuarios: UsuarioReciente[];
  };
}

export default function SuperadminPanel() {
  const [username, setUsername] = useState("");
  const [data, setData] = useState<MetricasSuperadmin | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargarMetricas = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = getTokenPayload();
      if (payload?.username) setUsername(payload.username);

      const res = await authFetch(getApiUrl("/api/admin/metricas-plataforma/"));
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "No fue posible obtener las métricas reales de plataforma.");
      }
      const json: MetricasSuperadmin = await res.json();
      setData(json);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error al cargar telemetría administrativa.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargarMetricas();
  }, [cargarMetricas]);

  const neg = data?.negocio;
  const cont = data?.contenido;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Banner Root */}
      <div className="bg-slate-950 text-white p-6 md:p-8 rounded-3xl shadow-lg border border-slate-800 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
        <div>
          <span className="bg-orange-600 text-white text-xs font-bold uppercase px-3 py-1 rounded-full">
            Acceso Root · Telemetría en Tiempo Real
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white mt-3 leading-tight">
            Superadministración:{" "}
            <span className="text-orange-500">{username || "Superusuario"}</span>
          </h1>
          <p className="text-slate-400 mt-2 text-xs md:text-sm max-w-xl leading-relaxed">
            Indicadores conectados directamente a la base de datos productiva: ingresos confirmados,
            distribución de los 6 planes, feedback de Miembros Fundadores y solicitudes ARCO-POL.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a
            href={getAdminUrl("")}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 px-5 rounded-xl shadow-md transition-all inline-block text-xs cursor-pointer"
          >
            Abrir Django Admin 🛠️
          </a>
          <a
            href={getAdminUrl("modulo_prevencion/solicitudderechoarco/")}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold py-3 px-4 rounded-xl transition-all inline-block text-xs cursor-pointer"
          >
            ⚖️ ARCO-POL ({cont?.solicitudes_arco_pendientes ?? 0} pend.)
          </a>
          <a
            href={getAdminUrl("modulo_prevencion/feedbackfundador/")}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-semibold py-3 px-4 rounded-xl transition-all inline-block text-xs cursor-pointer"
          >
            🌟 Feedback Fundador ({cont?.feedbacks_fundador_pendientes ?? 0})
          </a>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
          ⚠️ {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center space-y-3">
          <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Consultando base de datos en vivo...</p>
        </div>
      ) : (
        <>
          {/* KPIs reales de negocio y plataforma */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white dark:bg-slate-950 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
              <p className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
                MRR Suscripciones Activas
              </p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                ${(neg?.mrr_estimado_clp ?? 0).toLocaleString("es-CL")} CLP
              </p>
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                Pagos 30d: ${(neg?.ingresos_aprobados_30d_clp ?? 0).toLocaleString("es-CL")} CLP
              </span>
            </div>

            <div className="bg-white dark:bg-slate-950 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
              <p className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
                Usuarios Registrados
              </p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                {neg?.total_usuarios ?? 0} Cuentas
              </p>
              <span className="text-xs text-slate-500 font-semibold">
                {neg?.usuarios_activos_30d ?? 0} con actividad últimos 30 días
              </span>
            </div>

            <div className="bg-white dark:bg-slate-950 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
              <p className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
                Suscripciones Pagas
              </p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                {neg?.suscripciones_pagas_activas ?? 0} Activas
              </p>
              <span className="text-xs text-slate-500 font-semibold">
                {neg?.suscripciones_corporativas ?? 0} titulares multi-asiento
              </span>
            </div>

            <div className="bg-white dark:bg-slate-950 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
              <p className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
                Biblioteca & Motor BD
              </p>
              <p className="text-xl font-extrabold text-emerald-600 mt-1 flex items-center gap-2">
                <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full inline-block" />
                <span>{(cont?.total_plantillas ?? 0).toLocaleString("es-CL")} Docs</span>
              </p>
              <span className="text-xs text-slate-500 font-semibold">
                Motor activo: {neg?.motor_bd || "SQL"} · Contactos s/leer: {cont?.contactos_sin_leer ?? 0}
              </span>
            </div>
          </div>

          {/* Distribución Real por Plan + Feedbacks de Miembros Fundadores */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white dark:bg-slate-950 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Distribución Activa por Plan
              </h3>
              {neg?.distribucion_planes && Object.keys(neg.distribucion_planes).length > 0 ? (
                <div className="space-y-2.5">
                  {Object.entries(neg.distribucion_planes).map(([planNom, cantidad]) => (
                    <div
                      key={planNom}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <span className="font-bold text-slate-800 dark:text-slate-200">{planNom}</span>
                      <span className="px-2.5 py-0.5 rounded-full font-extrabold bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300">
                        {cantidad} {cantidad === 1 ? "suscripción" : "suscripciones"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Sin suscripciones registradas aún.</p>
              )}
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-slate-950 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  🌟 Últimas Recomendaciones de Miembros Fundadores ({cont?.feedbacks_fundador_total ?? 0})
                </h3>
                <a
                  href={getAdminUrl("modulo_prevencion/feedbackfundador/")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-orange-600 hover:underline"
                >
                  Responder en Admin →
                </a>
              </div>
              {!cont?.ultimos_feedbacks || cont.ultimos_feedbacks.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  Aún no hay recomendaciones recibidas desde el botón Feedback Fundador.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {cont.ultimos_feedbacks.map((fb) => (
                    <div
                      key={fb.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          @{fb.usuario_username} · <span className="text-orange-500">{fb.modulo_ruta}</span>
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                          {fb.estado_display}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{fb.mensaje}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Tabla Real de Últimos Usuarios */}
          <div className="bg-white dark:bg-slate-950 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Últimas Cuentas Registradas en Base de Datos
              </h3>
              <a
                href={getAdminUrl("modulo_prevencion/usuario/")}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-orange-600 hover:underline"
              >
                Gestionar todas →
              </a>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                    <th className="px-6 py-3">Usuario</th>
                    <th className="px-6 py-3">Correo</th>
                    <th className="px-6 py-3">Rol</th>
                    <th className="px-6 py-3">Plan Efectivo</th>
                    <th className="px-6 py-3">Alta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(neg?.ultimos_usuarios || []).map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="px-6 py-3.5 font-bold text-slate-900 dark:text-white">
                        {u.username}
                      </td>
                      <td className="px-6 py-3.5 text-slate-600 dark:text-slate-300">{u.email}</td>
                      <td className="px-6 py-3.5">
                        {u.is_superuser ? (
                          <span className="bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 px-2.5 py-0.5 rounded-full font-bold">
                            Superadmin
                          </span>
                        ) : u.is_staff ? (
                          <span className="bg-sky-100 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 px-2.5 py-0.5 rounded-full font-bold">
                            Moderador
                          </span>
                        ) : u.es_asiento_hijo ? (
                          <span className="bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 rounded-full font-bold">
                            Asiento Equipo
                          </span>
                        ) : (
                          <span className="text-slate-600 dark:text-slate-400 font-semibold">
                            {u.tipo_usuario}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-3.5 font-semibold text-emerald-600 dark:text-emerald-400">
                        {u.plan_nombre}
                      </td>
                      <td className="px-6 py-3.5 text-slate-500">
                        {new Date(u.date_joined).toLocaleDateString("es-CL")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
