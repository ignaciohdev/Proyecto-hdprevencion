"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authFetch, getApiUrl, getSessionUser, getTokenPayload } from "../../utils/api";

export interface PlantillaMaestra {
  id: number;
  nombre: string;
  tipo_archivo: "XLSX" | "DOCX" | "PDF" | string;
  rubro?: string;
  categoria?: string;
  tamano_bytes?: number;
  descargas_totales?: number;
  fecha_ultima_actualizacion: string;
  tiene_archivo?: boolean;
  soporta_edicion_nube?: boolean;
}

export interface DocumentoUsuario {
  id: number;
  username: string;
  plantilla_maestra: number;
  plantilla_maestra_detalle: PlantillaMaestra;
  datos_guardados: Record<string, unknown>;
  fecha_ultimo_guardado: string;
  esta_desactualizado: boolean;
}

interface UsuarioPerfil {
  id?: number;
  username?: string;
  email?: string;
  suscripcion_activa?: {
    plan_nombre?: string;
    plan_codigo?: string;
    periodo_descargas?: "SEMANAL" | "MENSUAL";
    edicion_nube?: boolean;
    limite_semanal?: number;
    limites?: {
      max_copias_nube?: number;
    };
  };
  contador_descargas?: {
    descargas_semanales?: number;
    descargas_utilizadas?: number;
    limite_periodo?: number;
    periodo?: "SEMANAL" | "MENSUAL";
    ilimitado?: boolean;
  };
}

export interface DocxPart {
  type: "text" | "image" | string;
  value: string;
}

export interface DocxCell {
  parts?: DocxPart[];
}

export interface DocxElement {
  type: string;
  rows?: DocxCell[][];
  parts?: DocxPart[];
}

export interface PreviewData {
  tipo: "XLSX" | "DOCX" | "PDF" | "PDF_FICHA" | string;
  data: {
    rows?: (string | number | boolean | null)[][];
    header?: DocxElement[];
    body?: DocxElement[];
    footer?: DocxElement[];
    url?: string;
    nombre?: string;
    rubro?: string;
    categoria?: string;
    tamano_bytes?: number;
    mensaje?: string;
  };
}

interface FacetasCatalogo {
  rubros: Record<string, number>;
  categorias: Record<string, number>;
  formatos: Record<string, number>;
}

const RUBROS_DISPONIBLES = [
  "Todos",
  "Transversal / General",
  "Minería",
  "Construcción",
  "Metalmecánica",
  "Salud",
  "Transporte",
  "Forestal",
  "Agropecuaria",
  "Retail / Comercio",
  "Industrial",
] as const;

const CATEGORIAS_DISPONIBLES = [
  "Todos",
  "Matrices IPER / MIPER",
  "Procedimientos y PTS",
  "Planes de Emergencia",
  "Comités Paritarios (CPHS)",
  "Capacitaciones, Charlas y ODI",
  "Protocolos MINSAL y DS 594",
  "Reglamentos y Legal (RIOHS / DS 44)",
  "Checklists e Inspecciones",
  "Otros Formatos SST",
] as const;

const FORMATOS_DISPONIBLES = [
  { label: "Todos", code: "Todos" },
  { label: "Excel (XLSX)", code: "XLSX" },
  { label: "Word (DOCX)", code: "DOCX" },
  { label: "Adobe PDF", code: "PDF" },
] as const;

type OrdenCatalogo = "recientes" | "populares" | "az";

export default function DocumentosPage() {
  const router = useRouter();

  // Sesión y usuario (opcional: el catálogo es público para maximizar conversión)
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [user, setUser] = useState<UsuarioPerfil | null>(null);
  const [documentos, setDocumentos] = useState<DocumentoUsuario[]>([]);

  // Catálogo paginado en servidor (+5.000 documentos)
  const [plantillas, setPlantillas] = useState<PlantillaMaestra[]>([]);
  const [totalFiltrado, setTotalFiltrado] = useState(0);
  const [totalBiblioteca, setTotalBiblioteca] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [facetas, setFacetas] = useState<FacetasCatalogo>({
    rubros: {},
    categorias: {},
    formatos: {},
  });
  const [loading, setLoading] = useState(true);

  // Filtros y búsqueda con debounce
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedRubro, setSelectedRubro] = useState<string>("Todos");
  const [selectedCategoria, setSelectedCategoria] = useState<string>("Todos");
  const [selectedFormato, setSelectedFormato] = useState<string>("Todos");
  const [orden, setOrden] = useState<OrdenCatalogo>("recientes");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 12;

  // Estados de descarga directa y modales de conversión / upgrade
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [authPromptTemplate, setAuthPromptTemplate] = useState<PlantillaMaestra | null>(null);
  const [quotaModalMessage, setQuotaModalMessage] = useState<string | null>(null);

  // Modal de Subida (Admins)
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    nombre: "",
    tipo_archivo: "DOCX",
    rubro: "",
    categoria: "",
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Modal de Previsualización (Ejemplo con Marca de Agua)
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<PlantillaMaestra | null>(null);
  const [previewData, setPreviewData] = useState<PreviewData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Debounce de búsqueda para no saturar al escribir sobre +5.000 documentos
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setCurrentPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Cargar sesión (silencioso, sin redirigir visitantes anónimos)
  const fetchUsuarioYCopias = useCallback(async () => {
    try {
      const sessionUser = await getSessionUser();
      if (!sessionUser) {
        setIsLoggedIn(false);
        setUser(null);
        setIsAdmin(false);
        return;
      }

      const [resUser, resDocs] = await Promise.all([
        authFetch(getApiUrl("/api/usuarios/perfil/"), {
          ...({ redirectOnFail: false } as Record<string, unknown>),
        }),
        authFetch(getApiUrl("/api/documentos-usuario/"), {
          ...({ redirectOnFail: false } as Record<string, unknown>),
        }),
      ]);

      if (resUser.ok) {
        const dataUser: UsuarioPerfil = await resUser.json();
        setUser(dataUser);
        setIsLoggedIn(true);
        const payload = getTokenPayload();
        setIsAdmin(Boolean(payload?.is_superuser || payload?.is_staff || sessionUser.is_staff || sessionUser.is_superuser));
      }
      if (resDocs.ok) {
        const dataDocs: DocumentoUsuario[] = await resDocs.json();
        setDocumentos(dataDocs);
      }
    } catch {
      setIsLoggedIn(false);
    }
  }, []);

  // Cargar página actual del catálogo desde el servidor
  const fetchCatalogo = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        paginado: "1",
        page: String(currentPage),
        page_size: String(ITEMS_PER_PAGE),
        orden,
      });
      if (selectedRubro !== "Todos") params.set("rubro", selectedRubro);
      if (selectedCategoria !== "Todos") params.set("categoria", selectedCategoria);
      if (selectedFormato !== "Todos") params.set("formato", selectedFormato);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const res = await fetch(getApiUrl(`/api/plantillas-maestras/?${params.toString()}`));
      if (!res.ok) throw new Error("Error al consultar la biblioteca documental.");
      const data = await res.json();

      setPlantillas(Array.isArray(data.results) ? data.results : []);
      setTotalFiltrado(Number(data.count || 0));
      setTotalBiblioteca(Number(data.total_biblioteca || data.count || 0));
      setTotalPages(Math.max(1, Number(data.total_pages || 1)));
      if (data.facetas) {
        setFacetas(data.facetas);
      }
    } catch {
      setPlantillas([]);
      setTotalFiltrado(0);
    } finally {
      setLoading(false);
    }
  }, [currentPage, orden, selectedRubro, selectedCategoria, selectedFormato, debouncedSearch]);

  useEffect(() => {
    fetchUsuarioYCopias();
  }, [fetchUsuarioYCopias]);

  useEffect(() => {
    fetchCatalogo();
  }, [fetchCatalogo]);

  const handleRestablecerFiltros = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedRubro("Todos");
    setSelectedCategoria("Todos");
    setSelectedFormato("Todos");
    setOrden("recientes");
    setCurrentPage(1);
  };

  // Descarga directa del archivo original (.docx / .xlsx / .pdf) descontando cupo
  const handleDescargarOriginal = async (plantilla: PlantillaMaestra) => {
    if (!isLoggedIn) {
      setAuthPromptTemplate(plantilla);
      return;
    }

    setDownloadingId(plantilla.id);
    try {
      const res = await authFetch(getApiUrl(`/api/plantillas-maestras/${plantilla.id}/descargar/`));
      if (!res.ok) {
        let errMsg = "No fue posible descargar el archivo.";
        let errCode = "";
        try {
          const errData = await res.json();
          errMsg = errData.error || errData.detail || errMsg;
          errCode = errData.code || "";
        } catch {
          // respuesta no JSON
        }
        if (res.status === 403 && errCode === "DOWNLOAD_QUOTA_EXCEEDED") {
          setQuotaModalMessage(errMsg);
          return;
        }
        alert(errMsg);
        return;
      }

      const blob = await res.blob();
      const disp = res.headers.get("Content-Disposition") || "";
      const matchName = disp.match(/filename="?([^"]+)"?/i);
      const extFallback = (plantilla.tipo_archivo || "docx").toLowerCase();
      const filename = matchName?.[1] || `${plantilla.nombre.replace(/[^a-zA-Z0-9_\-]/g, "_")}.${extFallback}`;

      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);

      await Promise.all([fetchUsuarioYCopias(), fetchCatalogo()]);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error de conexión al descargar el documento.");
    } finally {
      setDownloadingId(null);
    }
  };

  // Edición interactiva en la nube (solo plantillas con esquema soportado y planes con edicion_nube)
  const handleCrearDocumentoNube = async (plantilla: PlantillaMaestra) => {
    if (!isLoggedIn) {
      setAuthPromptTemplate(plantilla);
      return;
    }

    if (user?.suscripcion_activa && !user.suscripcion_activa.edicion_nube) {
      setQuotaModalMessage(
        "La edición interactiva en la nube está disponible desde el Plan Fundador ($10.000/mes). Con tu Plan Gratis puedes descargar directamente los archivos originales dentro de tu cupo de 10 descargas mensuales."
      );
      return;
    }

    let datosInicial: Record<string, unknown> = {};
    if (plantilla.id === 1 || plantilla.nombre.toUpperCase().includes("IPER")) {
      datosInicial = { filas: [] };
    } else if (plantilla.id === 2 || plantilla.nombre.toUpperCase().includes("TMERT")) {
      datosInicial = { repetitividad: "BAJO", fuerza: "BAJO", postura: "BAJO", conclusiones: "" };
    } else {
      datosInicial = { empresa: "", rut: "", direccion: "", brigadistas: "", zonas_seguridad: "" };
    }

    try {
      const res = await authFetch(getApiUrl("/api/documentos-usuario/"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plantilla_maestra: plantilla.id,
          datos_guardados: datosInicial,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || errData.error || "No se pudo crear la copia en la nube.");
      }
      const data = await res.json();
      router.push(`/documentos/editar/${data.id}`);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error al crear copia editable.");
    }
  };

  // Subida de plantilla individual (Admin)
  const handleUploadTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      alert("Selecciona un archivo (.xlsx, .docx o .pdf).");
      return;
    }
    setUploading(true);
    const formData = new FormData();
    formData.append("nombre", uploadForm.nombre);
    formData.append("tipo_archivo", uploadForm.tipo_archivo);
    if (uploadForm.rubro) formData.append("rubro", uploadForm.rubro);
    if (uploadForm.categoria) formData.append("categoria", uploadForm.categoria);
    formData.append("archivo_fuente", selectedFile);

    try {
      const res = await authFetch(getApiUrl("/api/plantillas-maestras/"), {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error("No se pudo subir la plantilla.");
      setIsUploadModalOpen(false);
      setUploadForm({ nombre: "", tipo_archivo: "DOCX", rubro: "", categoria: "" });
      setSelectedFile(null);
      await fetchCatalogo();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error al subir el archivo.");
    } finally {
      setUploading(false);
    }
  };

  const handleEliminarCopia = async (id: number) => {
    if (!confirm("¿Eliminar esta copia guardada en la nube?")) return;
    try {
      const res = await authFetch(getApiUrl(`/api/documentos-usuario/${id}/`), {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Error al eliminar la copia.");
      await fetchUsuarioYCopias();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error al eliminar.");
    }
  };

  const handleDescargarCopiaNube = async (id: number, type: "XLSX" | "DOCX", docName: string) => {
    const endpoint = type === "XLSX" ? "descargar-excel" : "descargar-docx";
    try {
      const res = await authFetch(getApiUrl(`/api/documentos-usuario/${id}/${endpoint}/`));
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (res.status === 403 && errData.code === "DOWNLOAD_QUOTA_EXCEEDED") {
          setQuotaModalMessage(errData.error);
          return;
        }
        throw new Error(errData.error || "Error al exportar la copia.");
      }
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      const cleanName = docName.replace(/[^a-zA-Z0-9_\-]/g, "_");
      link.setAttribute("download", `${cleanName}_${id}.${type.toLowerCase()}`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
      await fetchUsuarioYCopias();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "No se pudo descargar.");
    }
  };

  const handleOpenPreview = async (plantilla: PlantillaMaestra) => {
    setPreviewTemplate(plantilla);
    setIsPreviewModalOpen(true);
    setLoadingPreview(true);
    setPreviewError(null);
    setPreviewData(null);
    try {
      const res = await fetch(getApiUrl(`/api/plantillas-maestras/${plantilla.id}/preview/`));
      if (!res.ok) throw new Error("Vista previa resumida disponible al descargar el archivo.");
      const data: PreviewData = await res.json();
      setPreviewData(data);
    } catch (err: unknown) {
      setPreviewError(err instanceof Error ? err.message : "Vista previa no disponible.");
    } finally {
      setLoadingPreview(false);
    }
  };

  // Ventana compacta de páginas (ideal para 400+ páginas en +5.000 documentos)
  const paginasVisibles = useMemo(() => {
    const pages: (number | "...")[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (currentPage > 3) pages.push("...");
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (currentPage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
    return pages;
  }, [currentPage, totalPages]);

  const renderBadgeFormato = (formato: string) => {
    const fmt = (formato || "DOCX").toUpperCase();
    if (fmt === "XLSX") {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
          Excel XLSX
        </span>
      );
    }
    if (fmt === "DOCX") {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-md bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
          Word DOCX
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
        Adobe PDF
      </span>
    );
  };

  const formatTamano = (bytes?: number) => {
    if (!bytes || bytes <= 0) return null;
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  const descargasUsadas =
    user?.contador_descargas?.descargas_utilizadas ??
    user?.contador_descargas?.descargas_semanales ??
    0;
  const limiteDescargas =
    user?.contador_descargas?.limite_periodo ??
    user?.suscripcion_activa?.limite_semanal ??
    10;
  const periodoDescargas =
    user?.contador_descargas?.periodo ??
    user?.suscripcion_activa?.periodo_descargas ??
    "MENSUAL";
  const descargasIlimitadas = Boolean(
    user?.contador_descargas?.ilimitado || limiteDescargas >= 999999
  );
  const maxCopiasNube = user?.suscripcion_activa?.limites?.max_copias_nube ?? 0;

  const startIndex = totalFiltrado === 0 ? 0 : (currentPage - 1) * ITEMS_PER_PAGE + 1;
  const endIndex = Math.min(currentPage * ITEMS_PER_PAGE, totalFiltrado);

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200 transition-colors duration-300">
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* HERO BIBLIOTECA +5.000 DOCUMENTOS */}
        <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 text-white p-8 md:p-10 rounded-3xl shadow-xl border border-slate-800">
          <div className="absolute top-0 right-0 -mr-20 -mt-20 w-80 h-80 bg-orange-600/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-orange-600 text-white text-xs font-extrabold uppercase px-3 py-1 rounded-full shadow-sm tracking-wide">
                  Biblioteca Oficial SST Chile
                </span>
                <span className="bg-slate-800 text-slate-300 text-xs font-semibold px-2.5 py-0.5 rounded-full border border-slate-700">
                  D.S. N° 44 · Ley Karin · D.S. 594 · Ley 16.744
                </span>
              </div>
              <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight leading-tight">
                Repositorio Descargable de Formatos, PTS y Matrices
              </h1>
              <p className="text-slate-300 text-sm md:text-base max-w-2xl leading-relaxed">
                Explora nuestro catálogo profesional diseñado para más de 10 industrias chilenas.
                Descarga plantillas originales editables en <strong>Word (.docx)</strong>,{" "}
                <strong>Excel (.xlsx)</strong> y <strong>PDF</strong> listas para terreno y fiscalización.
              </p>
            </div>

            {isAdmin && (
              <button
                onClick={() => setIsUploadModalOpen(true)}
                className="inline-flex items-center gap-2 bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white font-bold py-3.5 px-6 rounded-2xl shadow-lg shadow-orange-600/25 transition-all cursor-pointer shrink-0"
              >
                <span>+ Subir Plantilla (Admin)</span>
              </button>
            )}
          </div>
        </div>

        {/* PANEL SUPERIOR: CONVERSIÓN VISITANTES O ESTADO DE CUOTA DEL USUARIO */}
        {!isLoggedIn ? (
          <div className="bg-gradient-to-r from-orange-600 to-amber-500 text-white p-6 rounded-3xl shadow-lg flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-orange-100">
                🎁 Acceso Inmediato + Oferta de Lanzamiento (Solo primeros 3 meses)
              </p>
              <h2 className="text-lg md:text-xl font-black">
                Crea tu cuenta gratis y descarga 10 documentos al mes, o obtén 100 descargas semanales con el Plan Fundador ($10.000/mes)
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/registro"
                className="bg-white text-slate-950 hover:bg-slate-100 font-extrabold text-xs px-5 py-3 rounded-xl shadow-md transition-all"
              >
                Crear Cuenta Gratis (10/mes)
              </Link>
              <Link
                href="/planes"
                className="bg-slate-950/90 hover:bg-slate-950 text-white font-bold text-xs px-5 py-3 rounded-xl border border-white/20 transition-all"
              >
                Ver Plan Fundador ($10.000) →
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Tarjeta de Cupo de Descargas (Mensual vs Semanal) */}
            <div className="bg-white dark:bg-slate-950 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Cupo de Descargas {periodoDescargas === "MENSUAL" ? "Mensuales" : "Semanales"}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Plan activo:{" "}
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {user?.suscripcion_activa?.plan_nombre || "Plan Gratis"}
                    </span>
                  </p>
                </div>
                <Link
                  href="/planes"
                  className="text-xs font-bold text-orange-600 dark:text-orange-400 hover:underline"
                >
                  Ampliar cupo →
                </Link>
              </div>

              <div className="space-y-2.5">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-slate-500">Descargas utilizadas</span>
                  <span className="text-orange-600 dark:text-orange-400 font-bold font-mono text-sm">
                    {descargasIlimitadas
                      ? `${descargasUsadas} descargados (Ilimitado)`
                      : `${descargasUsadas} de ${limiteDescargas}`}
                  </span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-900 rounded-full h-3 overflow-hidden">
                  <div
                    className="bg-orange-500 h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${
                        descargasIlimitadas
                          ? 4
                          : Math.min((descargasUsadas / Math.max(1, limiteDescargas)) * 100, 100)
                      }%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  {periodoDescargas === "MENSUAL"
                    ? "Tu cupo gratuito de 10 descargas se renueva cada nuevo mes calendario."
                    : "Tu cupo de suscriptor se renueva automáticamente todos los lunes."}
                </p>
              </div>
            </div>

            {/* Tarjeta de Copias Editables en la Nube */}
            <div className="bg-white dark:bg-slate-950 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Copias Editables en la Nube
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Plantillas interactivas guardadas en tu espacio personal
                </p>
              </div>

              {maxCopiasNube === 0 && !user?.suscripcion_activa?.edicion_nube ? (
                <div className="mt-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Descarga los formatos directo a tu PC gratis, o pasa al{" "}
                    <strong>Plan Fundador ($10.000)</strong> para guardar copias en la nube.
                  </p>
                  <Link
                    href="/planes"
                    className="text-xs font-extrabold px-3 py-2 rounded-lg bg-orange-600 text-white shrink-0"
                  >
                    Desbloquear
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5 mt-4">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-500">Copias guardadas</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold font-mono text-sm">
                      {maxCopiasNube === -1
                        ? `${documentos.length} guardadas (Ilimitadas)`
                        : `${documentos.length} de ${maxCopiasNube || 5}`}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-900 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${
                          maxCopiasNube === -1
                            ? 5
                            : Math.min((documentos.length / Math.max(1, maxCopiasNube || 5)) * 100, 100)
                        }%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* BUSCADOR, FILTROS Y LISTADO PAGINADO */}
        <section className="space-y-6">
          <div className="bg-white dark:bg-slate-950 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white flex flex-wrap items-center gap-2.5">
                  <span>📂 Catálogo Oficial</span>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-orange-100 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-300/60 dark:border-orange-800">
                    {totalFiltrado.toLocaleString("es-CL")}{" "}
                    {totalFiltrado === 1 ? "documento" : "documentos"}
                    {totalBiblioteca > totalFiltrado
                      ? ` de ${totalBiblioteca.toLocaleString("es-CL")}`
                      : ""}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Filtra por industria, categoría o formato y descarga el archivo original en un clic.
                </p>
              </div>

              {/* Controles de Búsqueda, Orden y Vista */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
                <div className="relative flex-1 sm:w-80">
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Buscar PTS, matriz, rubro, DS 44..."
                    className="w-full pl-4 pr-8 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs md:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  {searchInput && (
                    <button
                      onClick={() => setSearchInput("")}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Limpiar búsqueda"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <select
                  value={orden}
                  onChange={(e) => {
                    setOrden(e.target.value as OrdenCatalogo);
                    setCurrentPage(1);
                  }}
                  className="px-3 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <option value="recientes">Más recientes</option>
                  <option value="populares">Más descargados</option>
                  <option value="az">Nombre (A – Z)</option>
                </select>

                <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 self-end sm:self-auto">
                  <button
                    onClick={() => setViewMode("grid")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      viewMode === "grid"
                        ? "bg-white dark:bg-slate-800 text-orange-600 dark:text-orange-400 shadow-sm"
                        : "text-slate-500"
                    }`}
                  >
                    Tarjetas
                  </button>
                  <button
                    onClick={() => setViewMode("table")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      viewMode === "table"
                        ? "bg-white dark:bg-slate-800 text-orange-600 dark:text-orange-400 shadow-sm"
                        : "text-slate-500"
                    }`}
                  >
                    Tabla
                  </button>
                </div>
              </div>
            </div>

            {/* Píldoras de Filtros */}
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Rubro / Industria:
                  </span>
                  {(selectedRubro !== "Todos" ||
                    selectedCategoria !== "Todos" ||
                    selectedFormato !== "Todos" ||
                    debouncedSearch) && (
                    <button
                      onClick={handleRestablecerFiltros}
                      className="text-xs text-orange-600 dark:text-orange-400 hover:underline font-semibold cursor-pointer"
                    >
                      Restablecer filtros
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RUBROS_DISPONIBLES.map((rubro) => {
                    const isSelected = selectedRubro === rubro;
                    const count = facetas.rubros?.[rubro] || 0;
                    return (
                      <button
                        key={rubro}
                        onClick={() => {
                          setSelectedRubro(rubro);
                          setCurrentPage(1);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          isSelected
                            ? "bg-orange-600 text-white shadow-md"
                            : "bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        <span>{rubro}</span>
                        {count > 0 && (
                          <span
                            className={`text-[10px] px-1.5 rounded-full font-bold ${
                              isSelected
                                ? "bg-white/20 text-white"
                                : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2">
                <div className="lg:col-span-2">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Categoría Documental:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIAS_DISPONIBLES.map((cat) => {
                      const isSelected = selectedCategoria === cat;
                      const count = facetas.categorias?.[cat] || 0;
                      return (
                        <button
                          key={cat}
                          onClick={() => {
                            setSelectedCategoria(cat);
                            setCurrentPage(1);
                          }}
                          className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                            isSelected
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold shadow-sm"
                              : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
                          }`}
                        >
                          <span>{cat}</span>
                          {count > 0 && (
                            <span className="text-[10px] opacity-80 font-bold">({count})</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Formato:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {FORMATOS_DISPONIBLES.map((fmt) => {
                      const isSelected = selectedFormato === fmt.code;
                      const count = facetas.formatos?.[fmt.code] || 0;
                      return (
                        <button
                          key={fmt.code}
                          onClick={() => {
                            setSelectedFormato(fmt.code);
                            setCurrentPage(1);
                          }}
                          className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                            isSelected
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold shadow-sm"
                              : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
                          }`}
                        >
                          <span>{fmt.label}</span>
                          {count > 0 && (
                            <span className="text-[10px] opacity-80 font-bold">({count})</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RESULTADOS */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm font-semibold text-slate-400">
                Consultando biblioteca documental...
              </p>
            </div>
          ) : plantillas.length === 0 ? (
            <div className="bg-white dark:bg-slate-950 rounded-3xl p-12 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                No encontramos formatos con esa combinación de filtros
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Prueba con otras palabras clave o restablece los filtros activos para ver todo el catálogo.
              </p>
              <button
                onClick={handleRestablecerFiltros}
                className="bg-orange-600 hover:bg-orange-700 text-white font-bold py-2.5 px-5 rounded-xl text-xs cursor-pointer"
              >
                Restablecer filtros
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {viewMode === "grid" ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {plantillas.map((plantilla) => {
                    const sizeTxt = formatTamano(plantilla.tamano_bytes);
                    const isDownloading = downloadingId === plantilla.id;
                    return (
                      <div
                        key={plantilla.id}
                        className="group bg-white dark:bg-slate-950 p-6 rounded-2xl shadow-sm hover:shadow-xl border border-slate-200 dark:border-slate-800 hover:border-orange-500/50 transition-all flex flex-col justify-between"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            {renderBadgeFormato(plantilla.tipo_archivo)}
                            <span className="text-xs px-2.5 py-0.5 rounded-md font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 truncate max-w-[160px]">
                              {plantilla.rubro || "Transversal / General"}
                            </span>
                          </div>

                          <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors line-clamp-2 leading-snug">
                            {plantilla.nombre}
                          </h3>

                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="truncate">
                              • {plantilla.categoria || "Formato SST"}
                            </span>
                            {sizeTxt && <span className="font-mono text-[11px] shrink-0">{sizeTxt}</span>}
                          </div>

                          <div className="pt-2 border-t border-slate-100 dark:border-slate-900 flex items-center justify-between text-[11px] text-slate-400">
                            <span>
                              Actualizado:{" "}
                              {new Date(plantilla.fecha_ultima_actualizacion).toLocaleDateString("es-CL")}
                            </span>
                            {(plantilla.descargas_totales ?? 0) > 0 && (
                              <span>⬇ {plantilla.descargas_totales} descargas</span>
                            )}
                          </div>
                        </div>

                        {/* Acciones: Descarga Directa Original + Vista Previa (+ Editar en Nube si aplica) */}
                        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-900 space-y-2">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleOpenPreview(plantilla)}
                              className="w-2/5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold py-2.5 px-3 rounded-xl text-xs transition-all cursor-pointer"
                            >
                              Ver Ejemplo
                            </button>
                            <button
                              onClick={() => handleDescargarOriginal(plantilla)}
                              disabled={isDownloading}
                              className="w-3/5 bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-extrabold py-2.5 px-3 rounded-xl text-xs transition-all cursor-pointer shadow-md shadow-orange-600/20"
                            >
                              {isDownloading ? "Descargando..." : "⬇ Descargar Original"}
                            </button>
                          </div>

                          {plantilla.soporta_edicion_nube && (
                            <button
                              onClick={() => handleCrearDocumentoNube(plantilla)}
                              className="w-full py-2 px-3 rounded-xl text-[11px] font-bold border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-orange-500 hover:text-orange-600 dark:hover:text-orange-400 transition-colors cursor-pointer"
                            >
                              ☁ Personalizar en Editor Web
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-950 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs md:text-sm">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 font-bold uppercase text-[11px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                          <th className="px-5 py-3.5">Formato</th>
                          <th className="px-5 py-3.5">Documento</th>
                          <th className="px-5 py-3.5">Rubro</th>
                          <th className="px-5 py-3.5">Categoría</th>
                          <th className="px-5 py-3.5 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {plantillas.map((plantilla) => (
                          <tr
                            key={plantilla.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-900/60 transition-colors"
                          >
                            <td className="px-5 py-4 whitespace-nowrap">
                              {renderBadgeFormato(plantilla.tipo_archivo)}
                            </td>
                            <td className="px-5 py-4 font-bold text-slate-900 dark:text-white max-w-md">
                              <span className="line-clamp-2">{plantilla.nombre}</span>
                            </td>
                            <td className="px-5 py-4 whitespace-nowrap text-xs">
                              {plantilla.rubro || "Transversal / General"}
                            </td>
                            <td className="px-5 py-4 whitespace-nowrap text-slate-500 dark:text-slate-400 text-xs">
                              {plantilla.categoria || "Formato SST"}
                            </td>
                            <td className="px-5 py-4 whitespace-nowrap text-right space-x-2">
                              <button
                                onClick={() => handleOpenPreview(plantilla)}
                                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                              >
                                Ejemplo
                              </button>
                              <button
                                onClick={() => handleDescargarOriginal(plantilla)}
                                disabled={downloadingId === plantilla.id}
                                className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-sm cursor-pointer"
                              >
                                {downloadingId === plantilla.id ? "..." : "⬇ Descargar"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* PAGINACIÓN COMPACTA PARA +5.000 DOCUMENTOS */}
              <div className="bg-white dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Mostrando{" "}
                  <span className="font-bold text-slate-900 dark:text-white">{startIndex}</span> a{" "}
                  <span className="font-bold text-slate-900 dark:text-white">{endIndex}</span> de{" "}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {totalFiltrado.toLocaleString("es-CL")}
                  </span>{" "}
                  documentos
                </div>

                {totalPages > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                      disabled={currentPage === 1}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                    >
                      ← Anterior
                    </button>

                    {paginasVisibles.map((item, idx) =>
                      item === "..." ? (
                        <span key={`dots-${idx}`} className="px-2 text-xs text-slate-400">
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          onClick={() => setCurrentPage(item)}
                          className={`min-w-8 h-8 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            item === currentPage
                              ? "bg-orange-600 text-white shadow-sm"
                              : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}

                    <button
                      onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                    >
                      Siguiente →
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* MIS COPIAS Y EDICIONES GUARDADAS (SOLO USUARIOS AUTENTICADOS CON COPIAS) */}
        {isLoggedIn && documentos.length > 0 && (
          <section className="space-y-4 pt-4">
            <h2 className="text-xl font-black text-slate-900 dark:text-white">
              💾 Mis Copias Personalizadas en la Nube
            </h2>
            <div className="bg-white dark:bg-slate-950 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs md:text-sm">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900 text-slate-500 font-bold uppercase text-[11px] border-b border-slate-200 dark:border-slate-800">
                      <th className="px-6 py-3.5">Documento</th>
                      <th className="px-6 py-3.5">Último Guardado</th>
                      <th className="px-6 py-3.5">Vigencia</th>
                      <th className="px-6 py-3.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {documentos.map((doc) => (
                      <tr key={doc.id}>
                        <td className="px-6 py-4 font-bold text-slate-900 dark:text-white">
                          {doc.plantilla_maestra_detalle?.nombre || "Documento Personalizado"}
                        </td>
                        <td className="px-6 py-4 text-slate-500">
                          {new Date(doc.fecha_ultimo_guardado).toLocaleString("es-CL")}
                        </td>
                        <td className="px-6 py-4">
                          {doc.esta_desactualizado ? (
                            <span className="bg-red-100 text-red-700 text-xs px-2.5 py-0.5 rounded-full font-bold">
                              Desactualizado
                            </span>
                          ) : (
                            <span className="bg-emerald-100 text-emerald-700 text-xs px-2.5 py-0.5 rounded-full font-bold">
                              Al Día
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right space-x-3 whitespace-nowrap">
                          <button
                            onClick={() => router.push(`/documentos/editar/${doc.id}`)}
                            className="text-orange-600 hover:underline font-semibold cursor-pointer"
                          >
                            Editar
                          </button>
                          {doc.plantilla_maestra_detalle?.tipo_archivo === "DOCX" ? (
                            <button
                              onClick={() =>
                                handleDescargarCopiaNube(
                                  doc.id,
                                  "DOCX",
                                  doc.plantilla_maestra_detalle.nombre
                                )
                              }
                              className="text-slate-600 dark:text-slate-300 hover:underline font-semibold cursor-pointer"
                            >
                              Word
                            </button>
                          ) : doc.plantilla_maestra_detalle?.tipo_archivo === "XLSX" ? (
                            <button
                              onClick={() =>
                                handleDescargarCopiaNube(
                                  doc.id,
                                  "XLSX",
                                  doc.plantilla_maestra_detalle.nombre
                                )
                              }
                              className="text-slate-600 dark:text-slate-300 hover:underline font-semibold cursor-pointer"
                            >
                              Excel
                            </button>
                          ) : (
                            <button
                              onClick={() => router.push(`/documentos/editar/${doc.id}?print=true`)}
                              className="text-slate-600 dark:text-slate-300 hover:underline font-semibold cursor-pointer"
                            >
                              PDF
                            </button>
                          )}
                          <button
                            onClick={() => handleEliminarCopia(doc.id)}
                            className="text-red-500 hover:underline font-semibold cursor-pointer"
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
          </section>
        )}
      </main>

      {/* MODAL CONVERSIÓN VISITANTE ANÓNIMO AL INTENTAR DESCARGAR */}
      {authPromptTemplate && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl space-y-5">
            <div className="flex justify-between items-start gap-3">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600">
                  Descarga Gratuita Disponible
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                  Crea tu cuenta gratis para descargar
                </h3>
              </div>
              <button
                onClick={() => setAuthPromptTemplate(null)}
                className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs md:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Para descargar <strong>&ldquo;{authPromptTemplate.nombre}&rdquo;</strong> inicia sesión o
              regístrate sin costo. Tu cuenta gratuita incluye{" "}
              <strong>10 descargas todos los meses</strong> (o 100 descargas semanales con el Plan Fundador).
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href="/registro"
                className="flex-1 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs py-3 px-4 rounded-xl text-center shadow-md"
              >
                Registrarme Gratis →
              </Link>
              <Link
                href="/ingreso?next=/documentos"
                className="flex-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs py-3 px-4 rounded-xl text-center"
              >
                Ya tengo cuenta
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE LÍMITE DE CUOTA ALCANZADO -> UPGRADE A PLAN FUNDADOR */}
      {quotaModalMessage && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-950 border border-orange-500/50 rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl space-y-5">
            <div className="flex justify-between items-start gap-3">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600">
                  🌟 Oferta Plan Fundador ($10.000/mes)
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                  Amplía tu capacidad de descarga
                </h3>
              </div>
              <button
                onClick={() => setQuotaModalMessage(null)}
                className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs md:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {quotaModalMessage}
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setQuotaModalMessage(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-900 cursor-pointer"
              >
                Cerrar
              </button>
              <Link
                href="/planes"
                className="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-md"
              >
                Ver Planes y Mejorar →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* MODAL SUBIDA DE PLANTILLA MAESTRA (ADMINS) */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 md:p-8 max-w-md w-full shadow-2xl">
            <h2 className="text-xl font-bold mb-5 text-slate-900 dark:text-white">
              Subir Plantilla Oficial al Catálogo
            </h2>
            <form onSubmit={handleUploadTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Nombre del Documento</label>
                <input
                  type="text"
                  required
                  value={uploadForm.nombre}
                  onChange={(e) => setUploadForm({ ...uploadForm, nombre: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm"
                  placeholder="Ej. PTS Trabajos en Altura con Andamios"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Formato</label>
                  <select
                    value={uploadForm.tipo_archivo}
                    onChange={(e) => setUploadForm({ ...uploadForm, tipo_archivo: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs"
                  >
                    <option value="DOCX">Word (DOCX)</option>
                    <option value="XLSX">Excel (XLSX)</option>
                    <option value="PDF">Adobe PDF</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Rubro (Opcional)</label>
                  <select
                    value={uploadForm.rubro}
                    onChange={(e) => setUploadForm({ ...uploadForm, rubro: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs"
                  >
                    <option value="">Auto-detectar</option>
                    {RUBROS_DISPONIBLES.filter((r) => r !== "Todos").map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Categoría (Opcional)</label>
                <select
                  value={uploadForm.categoria}
                  onChange={(e) => setUploadForm({ ...uploadForm, categoria: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs"
                >
                  <option value="">Auto-detectar inteligentemente</option>
                  {CATEGORIAS_DISPONIBLES.filter((c) => c !== "Todos").map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Archivo Fuente</label>
                <input
                  type="file"
                  required
                  accept=".xlsx,.xls,.xlsm,.docx,.doc,.pdf"
                  onChange={(e) => setSelectedFile(e.target.files ? e.target.files[0] : null)}
                  className="w-full text-xs file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-orange-50 file:text-orange-700"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-semibold py-2.5 px-5 rounded-xl text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="bg-orange-600 hover:bg-orange-700 text-white font-bold py-2.5 px-5 rounded-xl text-xs cursor-pointer disabled:opacity-50"
                >
                  {uploading ? "Subiendo..." : "Subir Archivo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL VISTA PREVIA PROTEGIDA CON MARCA DE AGUA */}
      {isPreviewModalOpen && previewTemplate && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 md:p-8 max-w-4xl w-full max-h-[85vh] overflow-y-auto shadow-2xl relative space-y-5">
            <div className="flex justify-between items-start border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <span className="text-xs font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider">
                  Muestra Protegida del Documento
                </span>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {previewTemplate.nombre}
                </h2>
              </div>
              <button
                onClick={() => setIsPreviewModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            <div className="relative border border-slate-200 dark:border-slate-800 rounded-xl p-6 bg-slate-50 dark:bg-slate-900/30 select-none">
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden z-10 opacity-15">
                <div className="text-red-600 dark:text-red-400 font-black text-5xl md:text-7xl tracking-widest uppercase transform -rotate-45 whitespace-nowrap">
                  VISTA PREVIA • HD PREVENCIÓN
                </div>
              </div>

              {loadingPreview ? (
                <div className="flex flex-col items-center justify-center py-16 space-y-3">
                  <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-sm text-slate-400 font-semibold">
                    Generando muestra del documento...
                  </span>
                </div>
              ) : previewData?.tipo === "XLSX" && previewData.data.rows ? (
                <div className="overflow-x-auto max-h-[450px] border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-left border-collapse text-[11px] min-w-[700px] bg-white dark:bg-slate-950">
                    <tbody>
                      {previewData.data.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="border-b border-slate-100 dark:border-slate-900">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className="p-2 border-r border-slate-200 dark:border-slate-800 max-w-[200px] truncate"
                            >
                              {cell !== null && cell !== undefined ? String(cell) : ""}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : previewData?.tipo === "DOCX" && previewData.data.body ? (
                <div className="bg-white dark:bg-slate-950 p-6 rounded-xl border border-slate-200 dark:border-slate-800 max-h-[450px] overflow-y-auto space-y-3 text-xs md:text-sm leading-relaxed">
                  {previewData.data.body.map((el, idx) =>
                    el.type === "table" && el.rows ? (
                      <table
                        key={idx}
                        className="w-full border-collapse border border-slate-300 dark:border-slate-800 text-xs"
                      >
                        <tbody>
                          {el.rows.map((r, ri) => (
                            <tr key={ri}>
                              {r.map((c, ci) => (
                                <td
                                  key={ci}
                                  className="border border-slate-300 dark:border-slate-800 p-2"
                                >
                                  {c.parts?.map((p) => (p.type === "text" ? p.value : "")).join("")}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p key={idx}>
                        {el.parts?.map((p) => (p.type === "text" ? p.value : "")).join("")}
                      </p>
                    )
                  )}
                </div>
              ) : (
                <div className="py-8 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {previewTemplate.nombre}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                    {previewData?.data?.mensaje ||
                      previewError ||
                      `Ficha técnica oficial clasificada en ${previewTemplate.rubro || "SST Chile"} (${previewTemplate.categoria || previewTemplate.tipo_archivo}). Descarga el archivo original para visualizar y editar todas sus páginas.`}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 pt-2">
              <span className="text-xs text-slate-500">
                Formato original: <strong>{previewTemplate.tipo_archivo}</strong>
              </span>
              <button
                onClick={() => {
                  setIsPreviewModalOpen(false);
                  handleDescargarOriginal(previewTemplate);
                }}
                className="bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs px-5 py-3 rounded-xl shadow-md cursor-pointer"
              >
                ⬇ Descargar Archivo Original Completo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
