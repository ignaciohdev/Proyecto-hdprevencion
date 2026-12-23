"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { authFetch, getApiUrl, parseJsonResponse } from "../../../utils/api";
import { formatearRutChileno, validarRutChileno } from "../../../utils/rut";
import { useAuth } from "../../../hooks/useAuth";

type MutualidadCode = "ACHS" | "MUTUAL" | "IST" | "ISL" | "OTRA";
type EstadoTrabajador = "ACTIVO" | "LICENCIA" | "DESVINCULADO";
type TabActiva = "empresas" | "faenas" | "trabajadores";

interface CentroTrabajoItem {
  id: number;
  empresa: number;
  empresa_nombre?: string;
  empresa_rut?: string;
  nombre: string;
  direccion: string;
  comuna: string;
  region: string;
  es_casa_matriz: boolean;
  cant_trabajadores?: number;
  fecha_creacion?: string;
}

interface EmpresaItem {
  id: number;
  razon_social: string;
  nombre_fantasia: string;
  rut: string;
  giro: string;
  mutualidad: MutualidadCode;
  tasa_cotizacion_adicional: string | number;
  activo: boolean;
  cant_centros: number;
  cant_trabajadores: number;
  centros_trabajo?: CentroTrabajoItem[];
  fecha_creacion?: string;
}

interface TrabajadorItem {
  id: number;
  empresa: number;
  empresa_nombre?: string;
  centro_trabajo: number | null;
  centro_trabajo_nombre?: string | null;
  rut: string;
  nombres: string;
  apellidos: string;
  nombre_completo?: string;
  cargo: string;
  correo: string | null;
  telefono: string;
  fecha_ingreso: string | null;
  estado: EstadoTrabajador;
}

const REGIONES_CHILE = [
  "Arica y Parinacota",
  "Tarapacá",
  "Antofagasta",
  "Atacama",
  "Coquimbo",
  "Valparaíso",
  "Metropolitana de Santiago",
  "Libertador Gral. Bernardo O'Higgins",
  "Maule",
  "Ñuble",
  "Biobío",
  "La Araucanía",
  "Los Ríos",
  "Los Lagos",
  "Aysén del Gral. Carlos Ibáñez del Campo",
  "Magallanes y de la Antártica Chilena",
];

const MUTUALIDADES: { value: MutualidadCode; label: string }[] = [
  { value: "ACHS", label: "ACHS — Asociación Chilena de Seguridad" },
  { value: "MUTUAL", label: "Mutual de Seguridad CChC" },
  { value: "IST", label: "IST — Instituto de Seguridad del Trabajo" },
  { value: "ISL", label: "ISL — Instituto de Seguridad Laboral" },
  { value: "OTRA", label: "Otra Mutualidad / Administración Delegada" },
];

export default function EmpresasNominaPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<TabActiva>("empresas");

  const [empresas, setEmpresas] = useState<EmpresaItem[]>([]);
  const [centros, setCentros] = useState<CentroTrabajoItem[]>([]);
  const [trabajadores, setTrabajadores] = useState<TrabajadorItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  // Filtros
  const [filtroEmpresaId, setFiltroEmpresaId] = useState<string>("TODAS");
  const [filtroCentroId, setFiltroCentroId] = useState<string>("TODOS");
  const [filtroEstadoTrab, setFiltroEstadoTrab] = useState<string>("TODOS");
  const [busqueda, setBusqueda] = useState("");

  // Modal Empresa
  const [showEmpresaModal, setShowEmpresaModal] = useState(false);
  const [editingEmpresa, setEditingEmpresa] = useState<EmpresaItem | null>(null);
  const [empresaForm, setEmpresaForm] = useState({
    razon_social: "",
    nombre_fantasia: "",
    rut: "",
    giro: "",
    mutualidad: "ACHS" as MutualidadCode,
    tasa_cotizacion_adicional: "0.00",
    activo: true,
  });
  const [rutEmpresaError, setRutEmpresaError] = useState<string | null>(null);

  // Modal Faena / Centro de Trabajo
  const [showCentroModal, setShowCentroModal] = useState(false);
  const [editingCentro, setEditingCentro] = useState<CentroTrabajoItem | null>(null);
  const [centroForm, setCentroForm] = useState({
    empresa: "",
    nombre: "",
    direccion: "",
    comuna: "",
    region: "Metropolitana de Santiago",
    es_casa_matriz: false,
  });

  // Modal Trabajador
  const [showTrabajadorModal, setShowTrabajadorModal] = useState(false);
  const [editingTrabajador, setEditingTrabajador] = useState<TrabajadorItem | null>(null);
  const [trabajadorForm, setTrabajadorForm] = useState({
    empresa: "",
    centro_trabajo: "",
    rut: "",
    nombres: "",
    apellidos: "",
    cargo: "",
    correo: "",
    telefono: "",
    fecha_ingreso: "",
    estado: "ACTIVO" as EstadoTrabajador,
  });
  const [rutTrabajadorError, setRutTrabajadorError] = useState<string | null>(null);

  // Modal Carteles QR por Empresa
  const [qrEmpresa, setQrEmpresa] = useState<EmpresaItem | null>(null);
  const [copiadoUrl, setCopiadoUrl] = useState<string | null>(null);

  const cargarTodo = useCallback(async () => {
    setLoading(true);
    try {
      const [resEmp, resCen, resTrab] = await Promise.all([
        authFetch(getApiUrl("/api/empresas/")),
        authFetch(getApiUrl("/api/centros-trabajo/")),
        authFetch(getApiUrl("/api/trabajadores/")),
      ]);

      if (resEmp.ok) {
        const dEmp = await resEmp.json();
        setEmpresas(Array.isArray(dEmp) ? dEmp : dEmp.results || []);
      }
      if (resCen.ok) {
        const dCen = await resCen.json();
        setCentros(Array.isArray(dCen) ? dCen : dCen.results || []);
      }
      if (resTrab.ok) {
        const dTrab = await resTrab.json();
        setTrabajadores(Array.isArray(dTrab) ? dTrab : dTrab.results || []);
      }
    } catch {
      setFeedback({
        type: "error",
        text: "No fue posible sincronizar la cartera de empresas y trabajadores.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargarTodo();
  }, [cargarTodo]);

  // Cuotas del Plan
  const sub = user?.suscripcion_activa;
  const modoVitrina =
    !user?.is_superuser && !user?.is_staff && (sub?.modo_sst === "VITRINA" || (!sub && true));
  const limites = sub?.limites || {};
  const maxEmpresas = user?.is_superuser ? -1 : (limites.max_empresas ?? 0);
  const maxFaenasPorEmp = user?.is_superuser ? -1 : (limites.max_faenas_por_empresa ?? 0);
  const maxTrabTotal = user?.is_superuser ? -1 : (limites.max_trabajadores_total ?? 0);

  const totalTrabajadoresActivos = useMemo(
    () => trabajadores.filter((t) => t.estado === "ACTIVO").length,
    [trabajadores]
  );

  const formatQuota = (usado: number, maximo: number) => {
    if (maximo === -1) return `${usado} / Ilimitado`;
    if (maximo === 0) return `${usado} / 0 (Modo Vitrina)`;
    return `${usado} / ${maximo}`;
  };

  // Listas filtradas
  const empresasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return empresas;
    return empresas.filter(
      (e) =>
        e.razon_social.toLowerCase().includes(q) ||
        (e.nombre_fantasia || "").toLowerCase().includes(q) ||
        e.rut.toLowerCase().includes(q) ||
        (e.giro || "").toLowerCase().includes(q)
    );
  }, [empresas, busqueda]);

  const centrosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return centros.filter((c) => {
      if (filtroEmpresaId !== "TODAS" && String(c.empresa) !== filtroEmpresaId) return false;
      if (!q) return true;
      return (
        c.nombre.toLowerCase().includes(q) ||
        c.direccion.toLowerCase().includes(q) ||
        (c.comuna || "").toLowerCase().includes(q) ||
        (c.empresa_nombre || "").toLowerCase().includes(q)
      );
    });
  }, [centros, filtroEmpresaId, busqueda]);

  const trabajadoresFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return trabajadores.filter((t) => {
      if (filtroEmpresaId !== "TODAS" && String(t.empresa) !== filtroEmpresaId) return false;
      if (filtroCentroId !== "TODOS" && String(t.centro_trabajo || "") !== filtroCentroId) return false;
      if (filtroEstadoTrab !== "TODOS" && t.estado !== filtroEstadoTrab) return false;
      if (!q) return true;
      return (
        t.nombres.toLowerCase().includes(q) ||
        t.apellidos.toLowerCase().includes(q) ||
        t.rut.toLowerCase().includes(q) ||
        t.cargo.toLowerCase().includes(q) ||
        (t.empresa_nombre || "").toLowerCase().includes(q)
      );
    });
  }, [trabajadores, filtroEmpresaId, filtroCentroId, filtroEstadoTrab, busqueda]);

  // Acciones CRUD Empresa
  const abrirNuevaEmpresa = () => {
    setEditingEmpresa(null);
    setRutEmpresaError(null);
    setEmpresaForm({
      razon_social: "",
      nombre_fantasia: "",
      rut: "",
      giro: "",
      mutualidad: "ACHS",
      tasa_cotizacion_adicional: "0.00",
      activo: true,
    });
    setShowEmpresaModal(true);
  };

  const abrirEditarEmpresa = (emp: EmpresaItem) => {
    setEditingEmpresa(emp);
    setRutEmpresaError(null);
    setEmpresaForm({
      razon_social: emp.razon_social,
      nombre_fantasia: emp.nombre_fantasia || "",
      rut: emp.rut,
      giro: emp.giro || "",
      mutualidad: emp.mutualidad,
      tasa_cotizacion_adicional: String(emp.tasa_cotizacion_adicional ?? "0.00"),
      activo: emp.activo,
    });
    setShowEmpresaModal(true);
  };

  const guardarEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const checkRut = validarRutChileno(empresaForm.rut);
    if (!checkRut.valido) {
      setRutEmpresaError(checkRut.error || "RUT inválido.");
      return;
    }

    setSaving(true);
    try {
      const url = editingEmpresa
        ? getApiUrl(`/api/empresas/${editingEmpresa.id}/`)
        : getApiUrl("/api/empresas/");
      const res = await authFetch(url, {
        method: editingEmpresa ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...empresaForm,
          rut: checkRut.formateado,
        }),
      });
      const data = await parseJsonResponse< Record<string, unknown> >(res);
      if (!res.ok) {
        const msg =
          (data?.detail as string) ||
          (data?.error as string) ||
          (Array.isArray(data?.rut) ? String(data.rut[0]) : null) ||
          "No se pudo guardar la empresa.";
        throw new Error(msg);
      }

      setShowEmpresaModal(false);
      setFeedback({
        type: "success",
        text: editingEmpresa
          ? "Ficha de empresa actualizada correctamente."
          : "Empresa cliente creada con éxito. Ahora puedes registrar su Casa Matriz o Faena.",
      });
      await cargarTodo();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error al guardar la empresa.",
      });
    } finally {
      setSaving(false);
    }
  };

  const eliminarOArchivarEmpresa = async (emp: EmpresaItem) => {
    if (
      !window.confirm(
        `¿Deseas eliminar la empresa "${emp.razon_social}" (${emp.rut})? Si mantiene expedientes legales sujetos a conservación de 5 años, podrás archivarla.`
      )
    ) {
      return;
    }
    setFeedback(null);
    try {
      const res = await authFetch(getApiUrl(`/api/empresas/${emp.id}/`), {
        method: "DELETE",
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (errData?.error && emp.activo) {
          if (
            window.confirm(
              `${errData.error}\n\n¿Deseas archivar esta empresa (marcar como Inactiva) manteniendo intacto su respaldo legal?`
            )
          ) {
            const resArch = await authFetch(getApiUrl(`/api/empresas/${emp.id}/`), {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ activo: false }),
            });
            if (resArch.ok) {
              setFeedback({
                type: "info",
                text: `Empresa "${emp.razon_social}" archivada conforme al deber legal de conservación de 5 años.`,
              });
              await cargarTodo();
              return;
            }
          }
        }
        throw new Error(errData?.error || errData?.detail || "No fue posible eliminar la empresa.");
      }
      setFeedback({ type: "success", text: `Empresa "${emp.razon_social}" eliminada.` });
      await cargarTodo();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error al eliminar empresa.",
      });
    }
  };

  // Acciones CRUD Faenas / Centros de Trabajo
  const abrirNuevoCentro = (empresaPreseleccionada?: number) => {
    const defaultEmp =
      empresaPreseleccionada ||
      (filtroEmpresaId !== "TODAS" ? Number(filtroEmpresaId) : empresas[0]?.id) ||
      "";
    setEditingCentro(null);
    setCentroForm({
      empresa: String(defaultEmp),
      nombre: "",
      direccion: "",
      comuna: "",
      region: "Metropolitana de Santiago",
      es_casa_matriz: centros.filter((c) => String(c.empresa) === String(defaultEmp)).length === 0,
    });
    setShowCentroModal(true);
  };

  const abrirEditarCentro = (cen: CentroTrabajoItem) => {
    setEditingCentro(cen);
    setCentroForm({
      empresa: String(cen.empresa),
      nombre: cen.nombre,
      direccion: cen.direccion,
      comuna: cen.comuna || "",
      region: cen.region || "Metropolitana de Santiago",
      es_casa_matriz: cen.es_casa_matriz,
    });
    setShowCentroModal(true);
  };

  const guardarCentro = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!centroForm.empresa) {
      setFeedback({ type: "error", text: "Debes seleccionar una empresa mandante para la faena." });
      return;
    }

    setSaving(true);
    try {
      const url = editingCentro
        ? getApiUrl(`/api/centros-trabajo/${editingCentro.id}/`)
        : getApiUrl("/api/centros-trabajo/");
      const res = await authFetch(url, {
        method: editingCentro ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...centroForm,
          empresa: Number(centroForm.empresa),
        }),
      });
      const data = await parseJsonResponse<Record<string, unknown>>(res);
      if (!res.ok) {
        const msg =
          (data?.detail as string) ||
          (data?.error as string) ||
          "No se pudo guardar el centro de trabajo o faena.";
        throw new Error(msg);
      }

      setShowCentroModal(false);
      setFeedback({
        type: "success",
        text: editingCentro
          ? "Centro de trabajo actualizado."
          : "Centro de trabajo / faena registrado correctamente.",
      });
      await cargarTodo();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error al guardar faena.",
      });
    } finally {
      setSaving(false);
    }
  };

  const eliminarCentro = async (cen: CentroTrabajoItem) => {
    if (!window.confirm(`¿Eliminar el centro de trabajo "${cen.nombre}"?`)) return;
    try {
      const res = await authFetch(getApiUrl(`/api/centros-trabajo/${cen.id}/`), {
        method: "DELETE",
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.detail || errData?.error || "No se pudo eliminar la faena.");
      }
      setFeedback({ type: "success", text: `Faena "${cen.nombre}" eliminada.` });
      await cargarTodo();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error al eliminar faena.",
      });
    }
  };

  // Acciones CRUD Trabajadores
  const abrirNuevoTrabajador = (empresaPreseleccionada?: number) => {
    const defaultEmp =
      empresaPreseleccionada ||
      (filtroEmpresaId !== "TODAS" ? Number(filtroEmpresaId) : empresas[0]?.id) ||
      "";
    const primerCentro = centros.find((c) => String(c.empresa) === String(defaultEmp));
    setEditingTrabajador(null);
    setRutTrabajadorError(null);
    setTrabajadorForm({
      empresa: String(defaultEmp),
      centro_trabajo: primerCentro ? String(primerCentro.id) : "",
      rut: "",
      nombres: "",
      apellidos: "",
      cargo: "",
      correo: "",
      telefono: "",
      fecha_ingreso: new Date().toISOString().slice(0, 10),
      estado: "ACTIVO",
    });
    setShowTrabajadorModal(true);
  };

  const abrirEditarTrabajador = (trab: TrabajadorItem) => {
    setEditingTrabajador(trab);
    setRutTrabajadorError(null);
    setTrabajadorForm({
      empresa: String(trab.empresa),
      centro_trabajo: trab.centro_trabajo ? String(trab.centro_trabajo) : "",
      rut: trab.rut,
      nombres: trab.nombres,
      apellidos: trab.apellidos,
      cargo: trab.cargo,
      correo: trab.correo || "",
      telefono: trab.telefono || "",
      fecha_ingreso: trab.fecha_ingreso || "",
      estado: trab.estado,
    });
    setShowTrabajadorModal(true);
  };

  const guardarTrabajador = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const checkRut = validarRutChileno(trabajadorForm.rut);
    if (!checkRut.valido) {
      setRutTrabajadorError(checkRut.error || "RUT inválido.");
      return;
    }
    if (!trabajadorForm.empresa) {
      setFeedback({ type: "error", text: "Selecciona la empresa empleadora del trabajador." });
      return;
    }

    setSaving(true);
    try {
      const url = editingTrabajador
        ? getApiUrl(`/api/trabajadores/${editingTrabajador.id}/`)
        : getApiUrl("/api/trabajadores/");
      const payload = {
        empresa: Number(trabajadorForm.empresa),
        centro_trabajo: trabajadorForm.centro_trabajo ? Number(trabajadorForm.centro_trabajo) : null,
        rut: checkRut.formateado,
        nombres: trabajadorForm.nombres.trim(),
        apellidos: trabajadorForm.apellidos.trim(),
        cargo: trabajadorForm.cargo.trim(),
        correo: trabajadorForm.correo.trim() || null,
        telefono: trabajadorForm.telefono.trim(),
        fecha_ingreso: trabajadorForm.fecha_ingreso || null,
        estado: trabajadorForm.estado,
      };
      const res = await authFetch(url, {
        method: editingTrabajador ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await parseJsonResponse<Record<string, unknown>>(res);
      if (!res.ok) {
        const msg =
          (data?.detail as string) ||
          (data?.error as string) ||
          (Array.isArray(data?.non_field_errors) ? String(data.non_field_errors[0]) : null) ||
          (Array.isArray(data?.rut) ? String(data.rut[0]) : null) ||
          "No se pudo guardar la ficha del trabajador.";
        throw new Error(msg);
      }

      setShowTrabajadorModal(false);
      setFeedback({
        type: "success",
        text: editingTrabajador
          ? "Ficha laboral actualizada correctamente."
          : "Trabajador incorporado a la nómina SST.",
      });
      await cargarTodo();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error al guardar trabajador.",
      });
    } finally {
      setSaving(false);
    }
  };

  // URLs públicas para Carteles QR de la empresa seleccionada
  const originUrl = typeof window !== "undefined" ? window.location.origin : "";
  const prevUuid = user?.uuid || "";
  const qrUrlHallazgos =
    qrEmpresa && prevUuid
      ? `${originUrl}/participacion/${prevUuid}/reportar?empresa=${qrEmpresa.id}`
      : "";
  const qrUrlKarin =
    qrEmpresa && prevUuid
      ? `${originUrl}/participacion/${prevUuid}/buzon?empresa=${qrEmpresa.id}`
      : "";

  const copiarEnlace = async (url: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiadoUrl(tag);
      setTimeout(() => setCopiadoUrl(null), 2000);
    } catch {
      // Fallback silencioso
    }
  };

  const centrosDeEmpresaModalTrab = centros.filter(
    (c) => String(c.empresa) === String(trabajadorForm.empresa)
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* CABECERA MAESTRA Y BARRA DE CUOTAS DEL PLAN */}
      <div className="bg-slate-900 text-white p-6 md:p-8 rounded-3xl shadow-xl border border-slate-800 relative overflow-hidden print:hidden">
        <div className="absolute -right-20 -top-20 w-80 h-80 bg-orange-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-orange-500/15 text-orange-400 border border-orange-500/30">
              🏢 Registro Maestro Multi-Empresa (D.S. N° 44 · Ley 16.744)
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Empresas, Faenas y Nómina de Trabajadores
            </h1>
            <p className="text-slate-300 text-xs md:text-sm leading-relaxed">
              Configura aquí tus empresas asesoradas, sus centros de trabajo o faenas, la nómina de
              trabajadores con validación RUT Módulo 11 y descarga los carteles QR oficiales para
              murales de terreno.
            </p>
          </div>

          {/* Indicadores de Cuota del Plan Activo */}
          <div className="grid grid-cols-3 gap-2.5 bg-slate-950/80 p-3.5 rounded-2xl border border-slate-800 shrink-0">
            <div className="px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800/80 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Empresas</p>
              <p className="text-sm font-black text-orange-400 mt-0.5">
                {formatQuota(empresas.length, maxEmpresas)}
              </p>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800/80 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Faenas / Emp.</p>
              <p className="text-sm font-black text-sky-400 mt-0.5">
                {maxFaenasPorEmp === -1
                  ? "Ilimitadas"
                  : maxFaenasPorEmp === 0
                  ? "Vitrina"
                  : `Máx. ${maxFaenasPorEmp}`}
              </p>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800/80 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Trabajadores</p>
              <p className="text-sm font-black text-emerald-400 mt-0.5">
                {formatQuota(totalTrabajadoresActivos, maxTrabTotal)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* MENSAJES DE ESTADO */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs md:text-sm font-semibold flex items-center justify-between gap-4 print:hidden ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
              : feedback.type === "info"
              ? "bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800"
              : "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* NAVEGACIÓN DE PESTAÑAS + ACCIÓN PRIMARIA */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm print:hidden">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("empresas")}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              tab === "empresas"
                ? "bg-orange-600 text-white shadow-md"
                : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            🏢 1. Empresas Clientes ({empresas.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("faenas")}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              tab === "faenas"
                ? "bg-orange-600 text-white shadow-md"
                : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            🏗️ 2. Centros de Trabajo / Faenas ({centros.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("trabajadores")}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              tab === "trabajadores"
                ? "bg-orange-600 text-white shadow-md"
                : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            👷 3. Nómina de Trabajadores ({trabajadores.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tab === "empresas" && (
            <button
              type="button"
              onClick={abrirNuevaEmpresa}
              disabled={modoVitrina}
              title={modoVitrina ? "Activa el Plan Fundador ($9.990) o superior para crear empresas" : ""}
              className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-md cursor-pointer transition-colors"
            >
              + Nueva Empresa Cliente
            </button>
          )}
          {tab === "faenas" && (
            <button
              type="button"
              onClick={() => abrirNuevoCentro()}
              disabled={modoVitrina || empresas.length === 0}
              className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-md cursor-pointer transition-colors"
            >
              + Nueva Faena / Sucursal
            </button>
          )}
          {tab === "trabajadores" && (
            <button
              type="button"
              onClick={() => abrirNuevoTrabajador()}
              disabled={modoVitrina || empresas.length === 0}
              className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-md cursor-pointer transition-colors"
            >
              + Registrar Trabajador
            </button>
          )}
        </div>
      </div>

      {/* BARRA DE BÚSQUEDA Y FILTROS CONTEXTUALES */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-white dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 print:hidden">
        <div className={tab === "empresas" ? "md:col-span-12" : "md:col-span-5"}>
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder={
              tab === "empresas"
                ? "Buscar por razón social, RUT o giro económico..."
                : tab === "faenas"
                ? "Buscar faena por nombre, dirección o comuna..."
                : "Buscar trabajador por nombre, apellido, RUT o cargo..."
            }
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-orange-500"
          />
        </div>

        {tab !== "empresas" && (
          <div className={tab === "faenas" ? "md:col-span-7" : "md:col-span-3"}>
            <select
              value={filtroEmpresaId}
              onChange={(e) => {
                setFiltroEmpresaId(e.target.value);
                setFiltroCentroId("TODOS");
              }}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="TODAS">Todas las empresas ({empresas.length})</option>
              {empresas.map((emp) => (
                <option key={emp.id} value={String(emp.id)}>
                  {emp.razon_social} ({emp.rut})
                </option>
              ))}
            </select>
          </div>
        )}

        {tab === "trabajadores" && (
          <>
            <div className="md:col-span-2">
              <select
                value={filtroCentroId}
                onChange={(e) => setFiltroCentroId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="TODOS">Todas las faenas</option>
                {centros
                  .filter((c) => filtroEmpresaId === "TODAS" || String(c.empresa) === filtroEmpresaId)
                  .map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.nombre}
                    </option>
                  ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <select
                value={filtroEstadoTrab}
                onChange={(e) => setFiltroEstadoTrab(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="TODOS">Todos los estados</option>
                <option value="ACTIVO">Activos</option>
                <option value="LICENCIA">Licencia Médica</option>
                <option value="DESVINCULADO">Desvinculados</option>
              </select>
            </div>
          </>
        )}
      </div>

      {/* CONTENIDO PRINCIPAL */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center space-y-3">
          <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Cargando registros maestros...</p>
        </div>
      ) : tab === "empresas" ? (
        empresasFiltradas.length === 0 ? (
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center space-y-4">
            <div className="text-4xl">🏢</div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Aún no tienes empresas registradas en tu cartera
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Crea tu primera empresa cliente para habilitar matrices MIPER, Matriz Legal D.S. N° 44,
              Comité Paritario, entregas EPP, charlas QR y el canal confidencial Ley Karin.
            </p>
            {!modoVitrina ? (
              <button
                type="button"
                onClick={abrirNuevaEmpresa}
                className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white shadow-md cursor-pointer"
              >
                + Crear Mi Primera Empresa
              </button>
            ) : (
              <a
                href="/panel/planes"
                className="inline-block px-5 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white shadow-md"
              >
                🌟 Desbloquear con Plan Fundador ($9.990/mes)
              </a>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 print:hidden">
            {empresasFiltradas.map((emp) => (
              <div
                key={emp.id}
                className={`bg-white dark:bg-slate-950 rounded-3xl p-6 border shadow-sm flex flex-col justify-between gap-5 transition-all ${
                  emp.activo
                    ? "border-slate-200 dark:border-slate-800"
                    : "border-slate-300/60 dark:border-slate-800/50 opacity-75"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                          {emp.razon_social}
                        </h3>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            emp.activo
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                              : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          {emp.activo ? "Activa" : "Archivada"}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-orange-600 dark:text-orange-400 font-bold mt-0.5">
                        RUT: {emp.rut}
                        {emp.nombre_fantasia ? ` · ${emp.nombre_fantasia}` : ""}
                      </p>
                    </div>
                    <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800">
                      {emp.mutualidad} ({emp.tasa_cotizacion_adicional}%)
                    </span>
                  </div>

                  {emp.giro && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      Giro: {emp.giro}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setFiltroEmpresaId(String(emp.id));
                        setTab("faenas");
                      }}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-left cursor-pointer transition-colors"
                    >
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Faenas / Centros
                      </span>
                      <span className="text-sm font-black text-slate-900 dark:text-white">
                        🏗️ {emp.cant_centros} registrados →
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFiltroEmpresaId(String(emp.id));
                        setTab("trabajadores");
                      }}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-left cursor-pointer transition-colors"
                    >
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Nómina Activa
                      </span>
                      <span className="text-sm font-black text-slate-900 dark:text-white">
                        👷 {emp.cant_trabajadores} trabajadores →
                      </span>
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setQrEmpresa(emp)}
                    className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 cursor-pointer"
                  >
                    📱 Carteles QR de Faena
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => abrirNuevoCentro(emp.id)}
                      disabled={modoVitrina}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                    >
                      + Faena
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirEditarEmpresa(emp)}
                      disabled={modoVitrina}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                    >
                      ✏️ Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => eliminarOArchivarEmpresa(emp)}
                      disabled={modoVitrina}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-600 dark:text-rose-400 disabled:opacity-40 cursor-pointer"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === "faenas" ? (
        centrosFiltrados.length === 0 ? (
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center space-y-3">
            <div className="text-4xl">🏗️</div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              No hay centros de trabajo o faenas para el filtro actual
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Registra la Casa Matriz, obra, planta o sucursal de cada empresa para segmentar
              inspecciones, matrices MIPER y cuadrillas de trabajadores.
            </p>
            {empresas.length > 0 && !modoVitrina && (
              <button
                type="button"
                onClick={() => abrirNuevoCentro()}
                className="px-4 py-2 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white cursor-pointer"
              >
                + Registrar Centro de Trabajo
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-950 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                    <th className="px-5 py-3.5">Centro de Trabajo / Faena</th>
                    <th className="px-5 py-3.5">Empresa Mandante</th>
                    <th className="px-5 py-3.5">Dirección / Comuna / Región</th>
                    <th className="px-5 py-3.5 text-center">Dotación Activa</th>
                    <th className="px-5 py-3.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {centrosFiltrados.map((cen) => (
                    <tr key={cen.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-2">
                          <span>{cen.nombre}</span>
                          {cen.es_casa_matriz && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-extrabold">
                              Casa Matriz
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">
                        <div className="font-semibold">{cen.empresa_nombre || "-"}</div>
                        <div className="text-[11px] font-mono text-slate-400">{cen.empresa_rut}</div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">
                        <div>{cen.direccion}</div>
                        <div className="text-[11px] text-slate-400">
                          {[cen.comuna, cen.region].filter(Boolean).join(" · ")}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-center font-extrabold text-slate-800 dark:text-slate-200">
                        {cen.cant_trabajadores ?? 0}
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => abrirEditarCentro(cen)}
                          disabled={modoVitrina}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => eliminarCentro(cen)}
                          disabled={modoVitrina}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : trabajadoresFiltrados.length === 0 ? (
        <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center space-y-3">
          <div className="text-4xl">👷</div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            No hay trabajadores registrados con estos filtros
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Incorpora la nómina de trabajadores para vincular entregas de EPP/RIOHS firmadas,
            integrantes del Comité Paritario e investigaciones de accidentes.
          </p>
          {empresas.length > 0 && !modoVitrina && (
            <button
              type="button"
              onClick={() => abrirNuevoTrabajador()}
              className="px-4 py-2 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white cursor-pointer"
            >
              + Registrar Primer Trabajador
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-950 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                  <th className="px-5 py-3.5">Trabajador / RUT</th>
                  <th className="px-5 py-3.5">Cargo</th>
                  <th className="px-5 py-3.5">Empresa / Faena</th>
                  <th className="px-5 py-3.5">Contacto</th>
                  <th className="px-5 py-3.5 text-center">Estado</th>
                  <th className="px-5 py-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {trabajadoresFiltrados.map((trab) => (
                  <tr key={trab.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="px-5 py-3.5">
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {trab.nombres} {trab.apellidos}
                      </div>
                      <div className="text-[11px] font-mono text-orange-600 dark:text-orange-400 font-semibold">
                        {trab.rut}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-700 dark:text-slate-300">
                      {trab.cargo}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">
                      <div className="font-semibold">{trab.empresa_nombre || "-"}</div>
                      <div className="text-[11px] text-slate-400">
                        {trab.centro_trabajo_nombre || "Sin faena específica"}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">
                      <div>{trab.correo || "-"}</div>
                      {trab.telefono && <div className="text-[11px]">{trab.telefono}</div>}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                          trab.estado === "ACTIVO"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : trab.estado === "LICENCIA"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                            : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {trab.estado === "ACTIVO"
                          ? "Activo"
                          : trab.estado === "LICENCIA"
                          ? "Licencia Médica"
                          : "Desvinculado"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => abrirEditarTrabajador(trab)}
                        disabled={modoVitrina}
                        className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Editar Ficha
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: CREAR / EDITAR EMPRESA                                       */}
      {/* ===================================================================== */}
      {showEmpresaModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 md:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {editingEmpresa ? "Editar Empresa Cliente" : "Registrar Nueva Empresa Cliente"}
              </h3>
              <button
                type="button"
                onClick={() => setShowEmpresaModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={guardarEmpresa} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Razón Social Legal *
                  </label>
                  <input
                    type="text"
                    required
                    value={empresaForm.razon_social}
                    onChange={(e) => setEmpresaForm({ ...empresaForm, razon_social: e.target.value })}
                    placeholder="Ej. Ingeniería y Montajes Cordillera SpA"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    RUT Empresa (Módulo 11) *
                  </label>
                  <input
                    type="text"
                    required
                    value={empresaForm.rut}
                    onChange={(e) => {
                      const fmt = formatearRutChileno(e.target.value);
                      setEmpresaForm({ ...empresaForm, rut: fmt });
                      setRutEmpresaError(null);
                    }}
                    placeholder="Ej. 76.543.210-K"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono"
                  />
                  {rutEmpresaError && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">{rutEmpresaError}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Nombre de Fantasía
                  </label>
                  <input
                    type="text"
                    value={empresaForm.nombre_fantasia}
                    onChange={(e) => setEmpresaForm({ ...empresaForm, nombre_fantasia: e.target.value })}
                    placeholder="Opcional"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Giro o Actividad Económica
                  </label>
                  <input
                    type="text"
                    value={empresaForm.giro}
                    onChange={(e) => setEmpresaForm({ ...empresaForm, giro: e.target.value })}
                    placeholder="Ej. Obras civiles, transporte de carga, servicios industriales"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mutualidad (Ley 16.744) *
                  </label>
                  <select
                    value={empresaForm.mutualidad}
                    onChange={(e) =>
                      setEmpresaForm({ ...empresaForm, mutualidad: e.target.value as MutualidadCode })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                  >
                    {MUTUALIDADES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Cotización Adicional (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="10"
                    value={empresaForm.tasa_cotizacion_adicional}
                    onChange={(e) =>
                      setEmpresaForm({ ...empresaForm, tasa_cotizacion_adicional: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={empresaForm.activo}
                  onChange={(e) => setEmpresaForm({ ...empresaForm, activo: e.target.checked })}
                  className="rounded text-orange-600"
                />
                <span>Empresa activa en operación preventiva</span>
              </label>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowEmpresaModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Guardando..." : editingEmpresa ? "Guardar Cambios" : "Crear Empresa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: CREAR / EDITAR FAENA O CENTRO DE TRABAJO                     */}
      {/* ===================================================================== */}
      {showCentroModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 md:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {editingCentro ? "Editar Centro de Trabajo / Faena" : "Nuevo Centro de Trabajo / Faena"}
              </h3>
              <button
                type="button"
                onClick={() => setShowCentroModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={guardarCentro} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Empresa Mandante *
                </label>
                <select
                  required
                  value={centroForm.empresa}
                  onChange={(e) => setCentroForm({ ...centroForm, empresa: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                >
                  <option value="">Selecciona empresa...</option>
                  {empresas.map((emp) => (
                    <option key={emp.id} value={String(emp.id)}>
                      {emp.razon_social} ({emp.rut})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nombre de la Faena, Obra, Planta o Sucursal *
                </label>
                <input
                  type="text"
                  required
                  value={centroForm.nombre}
                  onChange={(e) => setCentroForm({ ...centroForm, nombre: e.target.value })}
                  placeholder="Ej. Casa Matriz Providencia / Planta Quilicura"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Dirección Física *
                </label>
                <input
                  type="text"
                  required
                  value={centroForm.direccion}
                  onChange={(e) => setCentroForm({ ...centroForm, direccion: e.target.value })}
                  placeholder="Ej. Av. Las Industrias 4500"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Comuna
                  </label>
                  <input
                    type="text"
                    value={centroForm.comuna}
                    onChange={(e) => setCentroForm({ ...centroForm, comuna: e.target.value })}
                    placeholder="Ej. Quilicura"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Región
                  </label>
                  <select
                    value={centroForm.region}
                    onChange={(e) => setCentroForm({ ...centroForm, region: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                  >
                    {REGIONES_CHILE.map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={centroForm.es_casa_matriz}
                  onChange={(e) => setCentroForm({ ...centroForm, es_casa_matriz: e.target.checked })}
                  className="rounded text-orange-600"
                />
                <span>Corresponde a la Casa Matriz de la empresa</span>
              </label>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCentroModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Guardando..." : editingCentro ? "Guardar Cambios" : "Registrar Faena"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: CREAR / EDITAR TRABAJADOR                                    */}
      {/* ===================================================================== */}
      {showTrabajadorModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xl w-full p-6 md:p-7 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {editingTrabajador ? "Editar Ficha de Trabajador" : "Registrar Trabajador en Nómina"}
              </h3>
              <button
                type="button"
                onClick={() => setShowTrabajadorModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={guardarTrabajador} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Empresa Empleadora *
                  </label>
                  <select
                    required
                    value={trabajadorForm.empresa}
                    onChange={(e) => {
                      const empId = e.target.value;
                      const primerCentro = centros.find((c) => String(c.empresa) === empId);
                      setTrabajadorForm({
                        ...trabajadorForm,
                        empresa: empId,
                        centro_trabajo: primerCentro ? String(primerCentro.id) : "",
                      });
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="">Selecciona empresa...</option>
                    {empresas.map((emp) => (
                      <option key={emp.id} value={String(emp.id)}>
                        {emp.razon_social}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Faena / Centro de Trabajo
                  </label>
                  <select
                    value={trabajadorForm.centro_trabajo}
                    onChange={(e) =>
                      setTrabajadorForm({ ...trabajadorForm, centro_trabajo: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="">Sin asignar / General</option>
                    {centrosDeEmpresaModalTrab.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    RUT Trabajador (Módulo 11) *
                  </label>
                  <input
                    type="text"
                    required
                    value={trabajadorForm.rut}
                    onChange={(e) => {
                      setTrabajadorForm({
                        ...trabajadorForm,
                        rut: formatearRutChileno(e.target.value),
                      });
                      setRutTrabajadorError(null);
                    }}
                    placeholder="Ej. 18.765.432-1"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono"
                  />
                  {rutTrabajadorError && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">{rutTrabajadorError}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Cargo u Ocupación *
                  </label>
                  <input
                    type="text"
                    required
                    value={trabajadorForm.cargo}
                    onChange={(e) => setTrabajadorForm({ ...trabajadorForm, cargo: e.target.value })}
                    placeholder="Ej. Maestro Eléctrico / Operador Grúa"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Nombres *
                  </label>
                  <input
                    type="text"
                    required
                    value={trabajadorForm.nombres}
                    onChange={(e) => setTrabajadorForm({ ...trabajadorForm, nombres: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Apellidos *
                  </label>
                  <input
                    type="text"
                    required
                    value={trabajadorForm.apellidos}
                    onChange={(e) => setTrabajadorForm({ ...trabajadorForm, apellidos: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Correo Electrónico
                  </label>
                  <input
                    type="email"
                    value={trabajadorForm.correo}
                    onChange={(e) => setTrabajadorForm({ ...trabajadorForm, correo: e.target.value })}
                    placeholder="Opcional"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={trabajadorForm.telefono}
                    onChange={(e) => setTrabajadorForm({ ...trabajadorForm, telefono: e.target.value })}
                    placeholder="Ej. +56 9 8765 4321"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Fecha de Ingreso
                  </label>
                  <input
                    type="date"
                    value={trabajadorForm.fecha_ingreso}
                    onChange={(e) =>
                      setTrabajadorForm({ ...trabajadorForm, fecha_ingreso: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Estado Laboral
                  </label>
                  <select
                    value={trabajadorForm.estado}
                    onChange={(e) =>
                      setTrabajadorForm({
                        ...trabajadorForm,
                        estado: e.target.value as EstadoTrabajador,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="ACTIVO">Activo</option>
                    <option value="LICENCIA">Licencia Médica</option>
                    <option value="DESVINCULADO">Desvinculado</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowTrabajadorModal(false)}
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
                    : editingTrabajador
                    ? "Actualizar Ficha"
                    : "Registrar Trabajador"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 4: CARTELES QR IMPRIMIBLES POR EMPRESA                          */}
      {/* ===================================================================== */}
      {qrEmpresa && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 md:p-8 shadow-2xl space-y-6 print:border-0 print:shadow-none">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                  Afiche Oficial para Mural de Terreno y Comedores
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                  {qrEmpresa.razon_social} ({qrEmpresa.rut})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Códigos QR aislados exclusivamente para esta empresa mandante (sin requerir clave a los trabajadores).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrEmpresa(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white text-lg font-bold print:hidden cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* QR 1: Reporte de Peligros y Hallazgos D.S. 44 */}
              <div className="p-5 rounded-2xl border-2 border-orange-500/40 bg-orange-50/40 dark:bg-slate-900/70 flex flex-col items-center text-center space-y-3">
                <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-orange-600 text-white">
                  ⚠️ Reporte de Riesgos (D.S. N° 44)
                </span>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                  Escanea para informar condiciones o actos inseguros en faena
                </p>
                {qrUrlHallazgos && (
                  <div className="p-3 bg-white rounded-2xl shadow-md">
                    <QRCodeSVG value={qrUrlHallazgos} size={156} level="M" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => copiarEnlace(qrUrlHallazgos, "hallazgos")}
                  className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline print:hidden cursor-pointer"
                >
                  {copiadoUrl === "hallazgos" ? "✓ Enlace copiado" : "📋 Copiar enlace directo"}
                </button>
              </div>

              {/* QR 2: Buzón Laboral y Canal Confidencial Ley Karin */}
              <div className="p-5 rounded-2xl border-2 border-indigo-500/40 bg-indigo-50/40 dark:bg-slate-900/70 flex flex-col items-center text-center space-y-3">
                <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-600 text-white">
                  ⚖️ Buzón & Canal Ley Karin
                </span>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                  Sugerencias preventivas y denuncias confidenciales (Ley N° 21.643)
                </p>
                {qrUrlKarin && (
                  <div className="p-3 bg-white rounded-2xl shadow-md">
                    <QRCodeSVG value={qrUrlKarin} size={156} level="M" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => copiarEnlace(qrUrlKarin, "karin")}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline print:hidden cursor-pointer"
                >
                  {copiadoUrl === "karin" ? "✓ Enlace copiado" : "📋 Copiar enlace directo"}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 text-white shadow-md cursor-pointer"
              >
                🖨️ Imprimir Cartel QR para Mural
              </button>
              <button
                type="button"
                onClick={() => setQrEmpresa(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
