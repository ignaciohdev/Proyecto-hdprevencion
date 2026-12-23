"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authFetch, getAdminUrl, getApiUrl, getTokenPayload } from "../../../utils/api";

interface PlantillaResumen {
  id: number;
  nombre: string;
  tipo_archivo: string;
  rubro: string;
  categoria: string;
  descargas_totales: number;
}

interface NoticiaResumen {
  id: number;
  titulo: string;
  categoria: string;
  estado: string;
  autor_name: string;
  fecha_publicacion: string;
}

interface ContenidoMetricas {
  total_plantillas: number;
  ultimas_plantillas: PlantillaResumen[];
  noticias_publicadas: number;
  noticias_borrador: number;
  ultimas_noticias: NoticiaResumen[];
  feedbacks_fundador_total: number;
  feedbacks_fundador_pendientes: number;
  contactos_sin_leer: number;
  solicitudes_capacitacion_pendientes: number;
  solicitudes_arco_pendientes: number;
}

export default function ModeradorPanel() {
  const [username, setUsername] = useState("");
  const [contenido, setContenido] = useState<ContenidoMetricas | null>(null);
  const [loading, setLoading] = useState(true);

  const cargarDatos = useCallback(async () => {
    setLoading(true);
    try {
      const payload = getTokenPayload();
      if (payload?.username) setUsername(payload.username);

      const res = await authFetch(getApiUrl("/api/admin/metricas-plataforma/"));
      if (res.ok) {
        const json = await res.json();
        setContenido(json.contenido || null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargarDatos();
  }, [cargarDatos]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Banner Moderador */}
      <div className="bg-slate-900 text-white p-6 md:p-8 rounded-3xl shadow-lg border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <span className="bg-blue-600 text-white text-xs font-bold uppercase px-3 py-1 rounded-full">
            Moderación & Contenidos Reales
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white mt-3 leading-tight">
            Panel de Moderación Editorial
          </h1>
          <p className="text-slate-300 mt-1.5 text-xs md:text-sm max-w-xl">
            Hola <strong>{username || "Moderador"}</strong>, supervisa en vivo la biblioteca documental,
            artículos normativos, consultas comerciales y recomendaciones del Plan Fundador.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/noticias"
            className="bg-orange-600 hover:bg-orange-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs"
          >
            📰 Gestor de Noticias
          </Link>
          <a
            href={getAdminUrl("modulo_prevencion/plantillamaestra/")}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-bold py-2.5 px-4 rounded-xl text-xs"
          >
            📁 Admin Plantillas
          </a>
        </div>
      </div>

      {/* KPIs Operativos Reales */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-500">Biblioteca Maestra</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {(contenido?.total_plantillas ?? 0).toLocaleString("es-CL")}
          </p>
          <span className="text-xs text-slate-400">Documentos indexados</span>
        </div>
        <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-500">Noticias Publicadas</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {contenido?.noticias_publicadas ?? 0}
          </p>
          <span className="text-xs text-slate-400">
            {contenido?.noticias_borrador ?? 0} en borrador
          </span>
        </div>
        <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-500">Feedback Fundadores</p>
          <p className="text-2xl font-black text-amber-600 mt-1">
            {contenido?.feedbacks_fundador_pendientes ?? 0}
          </p>
          <span className="text-xs text-slate-400">
            Pendientes ({contenido?.feedbacks_fundador_total ?? 0} totales)
          </span>
        </div>
        <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-500">Bandeja Comercial</p>
          <p className="text-2xl font-black text-sky-600 mt-1">
            {(contenido?.contactos_sin_leer ?? 0) + (contenido?.solicitudes_capacitacion_pendientes ?? 0)}
          </p>
          <span className="text-xs text-slate-400">
            {contenido?.contactos_sin_leer ?? 0} contactos · {contenido?.solicitudes_capacitacion_pendientes ?? 0} relatorías
          </span>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500 font-semibold">
          Cargando registros editoriales desde la base de datos...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Últimas Plantillas Maestras Reales */}
          <div className="bg-white dark:bg-slate-950 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900/50">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  📁 Últimas Plantillas Indexadas
                </h3>
                <a
                  href={getAdminUrl("modulo_prevencion/plantillamaestra/add/")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-orange-600 hover:bg-orange-700 text-white font-bold py-1.5 px-3 rounded-lg text-xs"
                >
                  + Subir Plantilla
                </a>
              </div>

              <div className="p-4 space-y-2.5">
                {!contenido?.ultimas_plantillas || contenido.ultimas_plantillas.length === 0 ? (
                  <p className="text-xs text-slate-500 p-4 text-center">
                    No hay plantillas cargadas todavía. Usa <code>python manage.py importar_documentos</code> o Django Admin.
                  </p>
                ) : (
                  contenido.ultimas_plantillas.map((pm) => (
                    <div
                      key={pm.id}
                      className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-xs"
                    >
                      <div className="overflow-hidden pr-3">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{pm.nombre}</p>
                        <p className="text-[11px] text-slate-500">
                          {pm.tipo_archivo} · {pm.rubro} · {pm.descargas_totales} descargas
                        </p>
                      </div>
                      <a
                        href={getAdminUrl(`modulo_prevencion/plantillamaestra/${pm.id}/change/`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-orange-600 hover:text-orange-500 font-bold shrink-0"
                      >
                        Editar
                      </a>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="px-6 py-3 border-t border-slate-100 dark:border-slate-900 text-center">
              <Link href="/documentos" className="text-xs font-semibold text-orange-600 hover:underline">
                Ver buscador público de documentos →
              </Link>
            </div>
          </div>

          {/* Últimas Noticias Reales */}
          <div className="bg-white dark:bg-slate-950 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900/50">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  📰 Artículos Normativos en Base de Datos
                </h3>
                <Link
                  href="/noticias"
                  className="bg-orange-600 hover:bg-orange-700 text-white font-bold py-1.5 px-3 rounded-lg text-xs"
                >
                  + Redactar en Portal
                </Link>
              </div>

              <div className="p-4 space-y-2.5">
                {!contenido?.ultimas_noticias || contenido.ultimas_noticias.length === 0 ? (
                  <p className="text-xs text-slate-500 p-4 text-center">
                    Aún no se han creado noticias personalizadas en BD (el portal público muestra los 6 artículos normativos base D.S. N° 44 y Ley Karin).
                  </p>
                ) : (
                  contenido.ultimas_noticias.map((n) => (
                    <div
                      key={n.id}
                      className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-xs"
                    >
                      <div className="overflow-hidden pr-3">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{n.titulo}</p>
                        <p className="text-[11px] text-slate-500">
                          Estado: {n.estado} · Autor: {n.autor_name}
                        </p>
                      </div>
                      <Link
                        href={`/noticias?id=${n.id}`}
                        className="text-orange-600 hover:text-orange-500 font-bold shrink-0"
                      >
                        Abrir
                      </Link>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="px-6 py-3 border-t border-slate-100 dark:border-slate-900 text-center">
              <a
                href={getAdminUrl("modulo_prevencion/noticia/")}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-slate-500 hover:underline"
              >
                Administrar noticias en Django Admin →
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
