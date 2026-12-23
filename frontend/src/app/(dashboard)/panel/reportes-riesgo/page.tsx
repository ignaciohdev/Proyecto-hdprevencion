"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { authFetch, getApiUrl } from "../../../utils/api";
import { useAuth } from "../../../hooks/useAuth";
import { useReportesRiesgo } from "./hooks/useReportesRiesgo";
import {
  ReportesHeaderStats,
  ReportesFiltrosBar,
  ReportesListado,
  ModalCrearReporte,
  ModalResolverReporte,
  ModalPlantillas,
  ModalInformeVisita,
  ModalFotoPreview,
} from "./components";
import { ReporteRiesgo, PlantillaHallazgo, FormCrearReporte, exportarCSV } from "./types";

export default function InspeccionesHallazgosPage() {
  const {
    reportesFiltrados, reportesPaginados, loading, error, metricas,
    empresasUnicas, faenasUnicas, busqueda, setBusqueda,
    filtroTipo, setFiltroTipo, filtroPeligro, setFiltroPeligro,
    filtroGravedad, setFiltroGravedad, filtroEstado, setFiltroEstado,
    filtroPlazo, setFiltroPlazo, filtroEmpresa, setFiltroEmpresa,
    filtroFaena, setFiltroFaena, orden, setOrden, limpiarFiltros,
    paginaActual, totalPaginas, cambiarPagina, fetchReportes,
    crearReporte, resolverReporte, eliminarReporte,
  } = useReportesRiesgo();

  // Estados de Modales
  const { user } = useAuth();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isPlantillasOpen, setIsPlantillasOpen] = useState(false);
  const [isInformeOpen, setIsInformeOpen] = useState(false);
  const [isResolveOpen, setIsResolveOpen] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [empresasQr, setEmpresasQr] = useState<{ id: number; razon_social: string; rut: string }[]>([]);
  const [selectedEmpQr, setSelectedEmpQr] = useState<string>("");
  const [selectedReporte, setSelectedReporte] = useState<ReporteRiesgo | null>(null);
  const [previewFotoUrl, setPreviewFotoUrl] = useState<string | null>(null);
  const [templateValues, setTemplateValues] = useState<Partial<FormCrearReporte> | null>(null);

  useEffect(() => {
    if (!isQrOpen) return;
    authFetch(getApiUrl("/api/empresas/"))
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        const list = Array.isArray(d) ? d : d.results || [];
        setEmpresasQr(list);
        if (list.length > 0 && !selectedEmpQr) {
          setSelectedEmpQr(String(list[0].id));
        }
      })
      .catch(() => {});
  }, [isQrOpen, selectedEmpQr]);

  const qrReportarUrl =
    user?.uuid && typeof window !== "undefined"
      ? `${window.location.origin}/participacion/${user.uuid}/reportar${
          selectedEmpQr ? `?empresa=${selectedEmpQr}` : ""
        }`
      : "";

  const handleSelectPlantilla = (p: PlantillaHallazgo) => {
    const fechaLim = new Date();
    fechaLim.setDate(fechaLim.getDate() + p.plazo_dias);
    setTemplateValues({
      tipo: p.tipo,
      clasificacion_peligro: p.clasificacion_peligro,
      norma_infringida: p.norma_infringida,
      descripcion: p.descripcion,
      probabilidad: p.probabilidad,
      severidad: p.severidad,
      jerarquia_control: p.jerarquia_control,
      medida_correctiva: p.medida_sugerida,
      fecha_limite: fechaLim.toISOString().split("T")[0],
    });
    setIsPlantillasOpen(false);
    setIsCreateOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* 1. Header con Métricas y Botones de Acción */}
      <ReportesHeaderStats
        metricas={metricas}
        onOpenPlantillas={() => setIsPlantillasOpen(true)}
        onOpenInforme={() => setIsInformeOpen(true)}
        onOpenCrear={() => { setTemplateValues(null); setIsCreateOpen(true); }}
        onOpenQr={() => setIsQrOpen(true)}
        onFilterVencidos={() => setFiltroPlazo("VENCIDO")}
      />

      {/* 2. Barra de Búsqueda y Filtros Técnicos */}
      <ReportesFiltrosBar
        busqueda={busqueda} setBusqueda={setBusqueda}
        filtroTipo={filtroTipo} setFiltroTipo={setFiltroTipo}
        filtroPeligro={filtroPeligro} setFiltroPeligro={setFiltroPeligro}
        filtroGravedad={filtroGravedad} setFiltroGravedad={setFiltroGravedad}
        filtroEstado={filtroEstado} setFiltroEstado={setFiltroEstado}
        filtroPlazo={filtroPlazo} setFiltroPlazo={setFiltroPlazo}
        filtroEmpresa={filtroEmpresa} setFiltroEmpresa={setFiltroEmpresa}
        filtroFaena={filtroFaena} setFiltroFaena={setFiltroFaena}
        empresasUnicas={empresasUnicas} faenasUnicas={faenasUnicas}
        orden={orden} setOrden={setOrden}
        onExportarCSV={() => exportarCSV(reportesFiltrados)}
        onLimpiarFiltros={limpiarFiltros}
      />

      {/* 3. Listado de Hallazgos y Paginación */}
      <ReportesListado
        loading={loading} error={error}
        reportesFiltrados={reportesFiltrados} reportesPaginados={reportesPaginados}
        paginaActual={paginaActual} totalPaginas={totalPaginas}
        onCambiarPagina={cambiarPagina} onRetry={fetchReportes}
        onLimpiarFiltros={limpiarFiltros}
        onOpenCrear={() => { setTemplateValues(null); setIsCreateOpen(true); }}
        onResolve={(r) => { setSelectedReporte(r); setIsResolveOpen(true); }}
        onDelete={eliminarReporte} onPreviewFoto={setPreviewFotoUrl}
      />

      {/* 4. Modales Modulares */}
      <ModalCrearReporte
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={crearReporte}
        initialValues={templateValues}
      />

      <ModalResolverReporte
        isOpen={isResolveOpen}
        reporte={selectedReporte}
        onClose={() => { setIsResolveOpen(false); setSelectedReporte(null); }}
        onSubmit={resolverReporte}
      />

      <ModalPlantillas
        isOpen={isPlantillasOpen}
        onClose={() => setIsPlantillasOpen(false)}
        onSelectPlantilla={handleSelectPlantilla}
      />

      <ModalInformeVisita
        isOpen={isInformeOpen}
        onClose={() => setIsInformeOpen(false)}
        reportes={reportesFiltrados}
        metricas={metricas}
      />

      <ModalFotoPreview
        url={previewFotoUrl}
        onClose={() => setPreviewFotoUrl(null)}
      />

      {isQrOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-center">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                📱 QR Reporte de Hallazgos en Terreno
              </h3>
              <button
                type="button"
                onClick={() => setIsQrOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comparte o imprime este QR en faena para que cualquier trabajador informe peligros o condiciones inseguras (Art. 10 D.S. N° 44) directo a tu bandeja.
            </p>
            {empresasQr.length > 0 && (
              <div className="text-left">
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Empresa Mandante asociada al QR:
                </label>
                <select
                  value={selectedEmpQr}
                  onChange={(e) => setSelectedEmpQr(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                >
                  {empresasQr.map((emp) => (
                    <option key={emp.id} value={String(emp.id)}>
                      {emp.razon_social} ({emp.rut})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {qrReportarUrl ? (
              <div className="flex flex-col items-center space-y-3 py-2">
                <div className="p-3 bg-white rounded-2xl shadow-md border border-slate-200 inline-block">
                  <QRCodeSVG value={qrReportarUrl} size={172} level="M" />
                </div>
                <a
                  href={qrReportarUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-mono text-orange-600 dark:text-orange-400 underline break-all"
                >
                  {qrReportarUrl}
                </a>
              </div>
            ) : (
              <p className="text-xs text-rose-500">Cargando identificador único del prevencionista...</p>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white cursor-pointer"
              >
                🖨️ Imprimir QR
              </button>
              <button
                type="button"
                onClick={() => setIsQrOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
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
