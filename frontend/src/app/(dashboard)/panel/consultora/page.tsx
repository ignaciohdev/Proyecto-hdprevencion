"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authFetch, getApiUrl, parseJsonResponse } from "../../../utils/api";

interface ResumenAsientos {
  titular_username: string;
  titular_email: string;
  plan_nombre: string;
  plan_codigo: string;
  asientos_totales: number;
  max_asientos_equipo: number;
  asientos_ocupados_total: number;
  asientos_equipo_creados: number;
  asientos_equipo_activos: number;
  asientos_disponibles: number;
  limite_descargas: number;
  descargas_utilizadas: number;
  periodo_descargas: "SEMANAL" | "MENSUAL";
  descargas_ilimitadas: boolean;
  documentos_equipo: number;
  empresas_equipo: number;
  accidentes_trabajo_anio: number;
}

interface AsientoMiembro {
  id: number;
  uuid: string;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  rol_etiqueta: string;
  is_active: boolean;
  mfa_enabled: boolean;
  last_login: string | null;
  date_joined: string;
}

interface RespuestaPortalAsientos {
  habilitado: boolean;
  resumen: ResumenAsientos;
  asientos: AsientoMiembro[];
}

export default function ConsultoraPanel() {
  const [portal, setPortal] = useState<RespuestaPortalAsientos | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [alertMsg, setAlertMsg] = useState<{ type: "success" | "error" | "info"; text: string } | null>(
    null
  );

  // Modal Crear / Editar Asiento
  const [showModal, setShowModal] = useState(false);
  const [editingSeat, setEditingSeat] = useState<AsientoMiembro | null>(null);
  const [seatForm, setSeatForm] = useState({
    username: "",
    email: "",
    first_name: "",
    cargo_rol: "",
    password: "",
  });

  const cargarPortalAsientos = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(getApiUrl("/api/usuarios/asientos/"));
      const data = await parseJsonResponse<RespuestaPortalAsientos & { error?: string }>(res);
      if (!res.ok) {
        throw new Error(data?.error || "No fue posible cargar el portal de asientos.");
      }
      setPortal(data);
    } catch (err: unknown) {
      setAlertMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Error al cargar los asientos del equipo.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargarPortalAsientos();
  }, [cargarPortalAsientos]);

  const abrirNuevoAsiento = () => {
    setEditingSeat(null);
    setSeatForm({
      username: "",
      email: "",
      first_name: "",
      cargo_rol: "Prevencionista en Terreno",
      password: "",
    });
    setShowModal(true);
  };

  const abrirEditarAsiento = (asiento: AsientoMiembro) => {
    setEditingSeat(asiento);
    setSeatForm({
      username: asiento.username,
      email: asiento.email,
      first_name: asiento.first_name || "",
      cargo_rol: asiento.last_name || "Prevencionista en Terreno",
      password: "",
    });
    setShowModal(true);
  };

  const handleGuardarAsiento = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertMsg(null);
    setSaving(true);
    try {
      if (editingSeat) {
        const payload: Record<string, unknown> = {
          first_name: seatForm.first_name,
          cargo_rol: seatForm.cargo_rol,
        };
        if (seatForm.password.trim()) {
          payload.password = seatForm.password.trim();
        }
        const res = await authFetch(getApiUrl(`/api/usuarios/asientos/${editingSeat.id}/`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await parseJsonResponse<{ message?: string; error?: string }>(res);
        if (!res.ok) throw new Error(data?.error || "No se pudo actualizar el asiento.");
        setAlertMsg({ type: "success", text: data.message || "Asiento actualizado." });
      } else {
        const res = await authFetch(getApiUrl("/api/usuarios/asientos/"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(seatForm),
        });
        const data = await parseJsonResponse<{ message?: string; error?: string }>(res);
        if (!res.ok) throw new Error(data?.error || "No se pudo crear el asiento.");
        setAlertMsg({ type: "success", text: data.message || "Nuevo asiento habilitado." });
      }
      setShowModal(false);
      await cargarPortalAsientos();
    } catch (err: unknown) {
      setAlertMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Error al procesar asiento.",
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleEstadoAsiento = async (asiento: AsientoMiembro) => {
    setAlertMsg(null);
    try {
      const res = await authFetch(getApiUrl(`/api/usuarios/asientos/${asiento.id}/`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !asiento.is_active }),
      });
      const data = await parseJsonResponse<{ message?: string; error?: string }>(res);
      if (!res.ok) throw new Error(data?.error || "No se pudo cambiar el estado del asiento.");
      setAlertMsg({
        type: "info",
        text: !asiento.is_active
          ? `Acceso reactivado para ${asiento.username}.`
          : `Acceso pausado temporalmente para ${asiento.username}.`,
      });
      await cargarPortalAsientos();
    } catch (err: unknown) {
      setAlertMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Error al actualizar acceso.",
      });
    }
  };

  const liberarAsiento = async (asiento: AsientoMiembro) => {
    if (
      !window.confirm(
        `¿Confirmas desvincular a "${asiento.username}" (${asiento.email}) de tu organización?\n\nPerderá acceso inmediato a tu cartera corporativa y el asiento quedará libre para otro prevencionista (conservando intacta la trazabilidad histórica de firmas y auditorías).`
      )
    ) {
      return;
    }
    setAlertMsg(null);
    try {
      const res = await authFetch(getApiUrl(`/api/usuarios/asientos/${asiento.id}/`), {
        method: "DELETE",
      });
      const data = await parseJsonResponse<{ message?: string; error?: string }>(res);
      if (!res.ok) throw new Error(data?.error || "No se pudo liberar el asiento.");
      setAlertMsg({ type: "success", text: data.message || "Asiento liberado correctamente." });
      await cargarPortalAsientos();
    } catch (err: unknown) {
      setAlertMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Error al desvincular asiento.",
      });
    }
  };

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center space-y-3">
        <div className="w-11 h-11 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-semibold text-slate-500">
          Sincronizando portal de asientos corporativos...
        </p>
      </div>
    );
  }

  const resumen = portal?.resumen;
  const asientos = portal?.asientos || [];
  const habilitado = Boolean(portal?.habilitado);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Banner Principal Multi-Asiento */}
      <div className="bg-slate-900 text-white p-6 md:p-8 rounded-3xl shadow-xl border border-slate-800 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
        <div className="space-y-2 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
            👥 Administración Multi-Asiento · {resumen?.plan_nombre || "Suscripción"}
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white leading-tight">
            Portal de Equipo:{" "}
            <span className="text-orange-500">{resumen?.titular_username || "Titular"}</span>
          </h1>
          <p className="text-slate-300 text-xs md:text-sm leading-relaxed">
            Habilita, pausa o libera las cuentas que ocupan los asientos incluidos en tu suscripción
            (<strong>4 asientos</strong> en Plan Corporativo o <strong>8 asientos ilimitados</strong> en
            Plan Enterprise). Todos los miembros comparten la cartera de empresas de la organización.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <div className="bg-slate-950/90 border border-slate-800 px-5 py-3 rounded-2xl text-center">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              Asientos Ocupados
            </p>
            <p className="text-2xl font-black text-orange-500 mt-1">
              {resumen ? `${resumen.asientos_ocupados_total} / ${resumen.asientos_totales}` : "1 / 1"}
            </p>
            <p className="text-[10px] text-slate-500">
              1 titular + {resumen?.asientos_equipo_creados ?? 0} equipo
            </p>
          </div>
          <div className="bg-slate-950/90 border border-slate-800 px-5 py-3 rounded-2xl text-center">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              Cupo Descargas
            </p>
            <p className="text-2xl font-black text-emerald-400 mt-1">
              {resumen?.descargas_ilimitadas
                ? "Ilimitado"
                : `${resumen?.descargas_utilizadas ?? 0} / ${resumen?.limite_descargas ?? 0}`}
            </p>
            <p className="text-[10px] text-slate-500">
              {resumen?.periodo_descargas === "MENSUAL" ? "Ciclo mensual" : "Ciclo semanal"}
            </p>
          </div>
        </div>
      </div>

      {/* Alertas */}
      {alertMsg && (
        <div
          className={`p-4 rounded-2xl border text-xs md:text-sm font-semibold flex items-center justify-between gap-4 ${
            alertMsg.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
              : alertMsg.type === "info"
              ? "bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800"
              : "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800"
          }`}
        >
          <span>{alertMsg.text}</span>
          <button
            type="button"
            onClick={() => setAlertMsg(null)}
            className="text-xs font-bold opacity-75 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Si el usuario tiene un plan individual (1 asiento), mostrar invitación a Corporativo / Enterprise */}
      {!habilitado ? (
        <div className="bg-white dark:bg-slate-950 rounded-3xl p-8 md:p-10 border border-slate-200 dark:border-slate-800 shadow-md text-center space-y-4">
          <div className="text-4xl">🏢</div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            Tu plan actual es Individual (1 Asiento)
          </h2>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
            Para habilitar cuentas adicionales para tu equipo de prevencionistas y operar con{" "}
            <strong>Marca Blanca</strong>, actualiza al{" "}
            <strong>Plan Corporativo (4 asientos — $79.990/mes)</strong> o al{" "}
            <strong>Plan Enterprise (8 asientos y acceso 100% ilimitado — $149.990/mes)</strong>.
          </p>
          <div className="pt-2">
            <Link
              href="/panel/planes"
              className="inline-block px-6 py-3 rounded-2xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white shadow-lg shadow-orange-600/20"
            >
              Ver Planes Corporativo (4) y Enterprise (8) →
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Métricas Reales del Equipo en Base de Datos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex items-center gap-4">
              <div className="text-2xl bg-orange-100 dark:bg-orange-950/40 p-3 rounded-xl">👤</div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                  Asientos Equipo Activos
                </p>
                <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                  {resumen?.asientos_equipo_activos ?? 0} de {resumen?.max_asientos_equipo ?? 0}
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex items-center gap-4">
              <div className="text-2xl bg-sky-100 dark:bg-sky-950/40 p-3 rounded-xl">🏢</div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                  Empresas en Cartera
                </p>
                <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                  {resumen?.empresas_equipo ?? 0} Empresas
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex items-center gap-4">
              <div className="text-2xl bg-indigo-100 dark:bg-indigo-950/40 p-3 rounded-xl">📁</div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                  Documentos en Nube
                </p>
                <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                  {resumen?.documentos_equipo ?? 0} Guardados
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex items-center gap-4">
              <div className="text-2xl bg-emerald-100 dark:bg-emerald-950/40 p-3 rounded-xl">🛡️</div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                  Accidentes Trabajo (Año)
                </p>
                <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {resumen?.accidentes_trabajo_anio ?? 0} Casos
                </p>
              </div>
            </div>
          </div>

          {/* Tabla Real de Asientos del Equipo */}
          <div className="bg-white dark:bg-slate-950 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  Cuentas Asociadas a tus Asientos ({asientos.length} / {resumen?.max_asientos_equipo ?? 0})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  El asiento #1 corresponde a tu cuenta titular ({resumen?.titular_email}). Aquí
                  administras los {resumen?.max_asientos_equipo ?? 0} asientos adicionales de tu equipo.
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                {(resumen?.asientos_disponibles ?? 0) > 0 ? (
                  <button
                    type="button"
                    onClick={abrirNuevoAsiento}
                    className="bg-orange-600 hover:bg-orange-700 text-white font-extrabold py-2.5 px-4 rounded-xl text-xs shadow-md transition-all cursor-pointer"
                  >
                    + Habilitar Nuevo Asiento ({resumen?.asientos_disponibles} disp.)
                  </button>
                ) : (resumen?.asientos_totales ?? 0) < 8 ? (
                  <Link
                    href="/panel/planes"
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold py-2.5 px-4 rounded-xl text-xs shadow-md transition-all"
                  >
                    🚀 Ampliar a 8 Asientos (Plan Enterprise)
                  </Link>
                ) : (
                  <span className="text-xs font-bold text-slate-400 px-3 py-2 bg-slate-100 dark:bg-slate-900 rounded-xl">
                    8 / 8 Asientos Ocupados
                  </span>
                )}
              </div>
            </div>

            {asientos.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Aún no has habilitado cuentas de equipo en tus asientos disponibles
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Crea las credenciales de tus prevencionistas asociados para que operen sobre la
                  cartera de empresas y descarguen documentos bajo tu suscripción.
                </p>
                <button
                  type="button"
                  onClick={abrirNuevoAsiento}
                  className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white cursor-pointer"
                >
                  + Crear Primer Asiento de Equipo
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                      <th className="px-6 py-3.5">Usuario / Correo</th>
                      <th className="px-6 py-3.5">Nombre / Rol Asignado</th>
                      <th className="px-6 py-3.5 text-center">Seguridad MFA</th>
                      <th className="px-6 py-3.5">Último Acceso</th>
                      <th className="px-6 py-3.5 text-center">Estado</th>
                      <th className="px-6 py-3.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {asientos.map((asiento) => (
                      <tr
                        key={asiento.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                      >
                        <td className="px-6 py-4">
                          <div className="font-extrabold text-slate-900 dark:text-white">
                            {asiento.username}
                          </div>
                          <div className="text-[11px] text-slate-500">{asiento.email}</div>
                        </td>
                        <td className="px-6 py-4 font-semibold text-slate-700 dark:text-slate-300">
                          {asiento.rol_etiqueta}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span
                            className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${
                              asiento.mfa_enabled
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                            }`}
                          >
                            {asiento.mfa_enabled ? "MFA Activo" : "Pendiente MFA"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-slate-500 dark:text-slate-400">
                          {asiento.last_login
                            ? new Date(asiento.last_login).toLocaleString("es-CL")
                            : "Sin ingreso aún"}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span
                            className={`text-[10px] px-2.5 py-1 rounded-full font-extrabold ${
                              asiento.is_active
                                ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400"
                                : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                            }`}
                          >
                            {asiento.is_active ? "Activo" : "Pausado"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => abrirEditarAsiento(asiento)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
                          >
                            Editar / Clave
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleEstadoAsiento(asiento)}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-bold cursor-pointer"
                          >
                            {asiento.is_active ? "Pausar" : "Reactivar"}
                          </button>
                          <button
                            type="button"
                            onClick={() => liberarAsiento(asiento)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-bold cursor-pointer"
                          >
                            Liberar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* MODAL CREAR / EDITAR ASIENTO */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 md:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {editingSeat
                  ? `Configurar Asiento: ${editingSeat.username}`
                  : "Habilitar Nuevo Asiento de Equipo"}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleGuardarAsiento} className="space-y-3.5">
              {!editingSeat && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Nombre de Usuario (Login) *
                    </label>
                    <input
                      type="text"
                      required
                      value={seatForm.username}
                      onChange={(e) => setSeatForm({ ...seatForm, username: e.target.value })}
                      placeholder="Ej. camila.prevencion"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Correo Electrónico Corporativo *
                    </label>
                    <input
                      type="email"
                      required
                      value={seatForm.email}
                      onChange={(e) => setSeatForm({ ...seatForm, email: e.target.value })}
                      placeholder="Ej. camila@tuconsultora.cl"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nombre del Profesional
                </label>
                <input
                  type="text"
                  value={seatForm.first_name}
                  onChange={(e) => setSeatForm({ ...seatForm, first_name: e.target.value })}
                  placeholder="Ej. Camila Rojas"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Rol o Especialidad en el Equipo
                </label>
                <input
                  type="text"
                  value={seatForm.cargo_rol}
                  onChange={(e) => setSeatForm({ ...seatForm, cargo_rol: e.target.value })}
                  placeholder="Ej. Experta SST en Terreno / Auditora D.S. N° 44"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {editingSeat
                    ? "Nueva Contraseña (dejar en blanco para mantener actual)"
                    : "Contraseña Inicial Segura (mín. 8 caracteres) *"}
                </label>
                <input
                  type="password"
                  required={!editingSeat}
                  minLength={8}
                  value={seatForm.password}
                  onChange={(e) => setSeatForm({ ...seatForm, password: e.target.value })}
                  placeholder="Mínimo 8 caracteres alfanuméricos"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {saving
                    ? "Guardando..."
                    : editingSeat
                    ? "Guardar Cambios"
                    : "Habilitar Asiento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
