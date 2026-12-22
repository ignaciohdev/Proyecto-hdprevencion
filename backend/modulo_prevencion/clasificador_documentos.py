"""
Clasificador taxonómico automático de documentos SST chilenos.
Utilizado tanto al subir plantillas individuales como en el comando de
importación masiva (`importar_documentos`) para bibliotecas de +5.000 archivos.
"""

import os
import re
import unicodedata


RUBROS_OFICIALES = (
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
)

CATEGORIAS_OFICIALES = (
    "Matrices IPER / MIPER",
    "Procedimientos y PTS",
    "Planes de Emergencia",
    "Comités Paritarios (CPHS)",
    "Capacitaciones, Charlas y ODI",
    "Protocolos MINSAL y DS 594",
    "Reglamentos y Legal (RIOHS / DS 44)",
    "Checklists e Inspecciones",
    "Otros Formatos SST",
)


def normalizar_texto_busqueda(texto: str) -> str:
    base = unicodedata.normalize("NFD", texto or "")
    sin_tildes = "".join(c for c in base if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", sin_tildes).lower().strip()


def limpiar_titulo_archivo(nombre_archivo: str) -> str:
    """Convierte un nombre de archivo crudo en un título legible y limpio."""
    sin_ext = os.path.splitext(os.path.basename(nombre_archivo))[0]
    limpio = re.sub(r"[_\-]+", " ", sin_ext)
    limpio = re.sub(r"\s+", " ", limpio).strip()
    return limpio[:255] if limpio else "Documento SST"


def detectar_tipo_archivo(nombre_o_ext: str) -> str | None:
    """Mapea extensiones Office/PDF a los 3 códigos soportados (`XLSX`, `DOCX`, `PDF`)."""
    low = (nombre_o_ext or "").lower().strip()
    if low in ("xlsx", "xls", "xlsm") or low.endswith((".xlsx", ".xls", ".xlsm")):
        return "XLSX"
    if low in ("docx", "doc") or low.endswith((".docx", ".doc")):
        return "DOCX"
    if low == "pdf" or low.endswith(".pdf"):
        return "PDF"
    return None


def inferir_taxonomia_documento(
    nombre: str,
    ruta_contexto: str = "",
    tipo_archivo: str = "",
) -> dict[str, str]:
    """
    Infiere `rubro`, `categoria` y `tipo_archivo` evaluando tanto el nombre del
    documento como la jerarquía de carpetas de origen (`ruta_contexto`).
    """
    combinado = normalizar_texto_busqueda(f"{ruta_contexto} {nombre}")

    # 1. Inferencia de Rubro / Industria
    rubro = "Transversal / General"
    if re.search(r"mineri|minero|minera|\bmina\b|rajo|subterrane|relave|tranque|codelco|chancado|yacimiento|sernageomin|ds\s*132", combinado):
        rubro = "Minería"
    elif re.search(r"construc|\bobra\b|edificac|andamio|excavac|faena vial|hormigon|albanil|demolicion|enfierrad|moldaje|izaje|grua", combinado):
        rubro = "Construcción"
    elif re.search(r"metalmecanic|soldadur|soldador|esmeril|torno|oxicorte|mecanizad|taller mecanico|caldereria|metalurg|fundicion", combinado):
        rubro = "Metalmecánica"
    elif re.search(r"\bsalud\b|clinic|hospital|bioseguridad|enfermer|medico|paciente|farmac|\breas\b|laboratorio clinico|biologico|cortopunzante", combinado):
        rubro = "Salud"
    elif re.search(r"transport|flota|conductor|camion|chofer|vehiculo|ruta|transito|vial|logistica|montacarga|grua horquilla", combinado):
        rubro = "Transporte"
    elif re.search(r"forestal|\btala\b|motosierra|silvicult|aserrader|madera|troza|cosecha forestal|bosque|celulosa", combinado):
        rubro = "Forestal"
    elif re.search(r"\bagro|agricol|plaguicida|pesticida|\bcampo\b|riego|ganader|cosecha|fruticol|predio|fumigac|tractor|packing", combinado):
        rubro = "Agropecuaria"
    elif re.search(r"retail|comercio|supermercad|bodega|cajero|tienda|reponedor|punto de venta|almacen|centro comercial|oficina", combinado):
        rubro = "Retail / Comercio"
    elif re.search(r"industri|planta|manufactur|quimic|subestacion|electric|caldera|\bloto\b|bloqueo|fabrica|sustancias peligrosas", combinado):
        rubro = "Industrial"

    # 2. Inferencia de Categoría / Tipo Documental
    categoria = "Otros Formatos SST"
    if re.search(r"\biper\b|\bmiper\b|\biperc\b|matriz de riesgo|identificacion de peligro|evaluacion de riesgo", combinado):
        categoria = "Matrices IPER / MIPER"
    elif re.search(r"procedimiento|\bpts\b|\bast\b|\bart\b|instructivo|trabajo seguro|permiso de trabajo", combinado):
        categoria = "Procedimientos y PTS"
    elif re.search(r"emergenc|evacuac|sismo|incendio|contingenc|simulacr|brigad|rescate|primeros auxilios", combinado):
        categoria = "Planes de Emergencia"
    elif re.search(r"comite paritario|\bcphs\b|copasst|paritario|acta de sesion|constitucion cphs", combinado):
        categoria = "Comités Paritarios (CPHS)"
    elif re.search(r"charla|capacitac|induccion|5 minuto|\bodi\b|\birl\b|informacion de riesgo|entrenamiento|diploma|asistencia", combinado):
        categoria = "Capacitaciones, Charlas y ODI"
    elif re.search(r"tmert|ds\s*594|sanitari|planesi|prexor|ruido|silice|radiacion uv|psicosocial|ceal|istass|ergonom|mmc|manejo manual", combinado):
        categoria = "Protocolos MINSAL y DS 594"
    elif re.search(r"reglamento|\briohs\b|politica|ds\s*44|ley\s*karin|ley\s*16744|ley\s*20123|ds\s*76|subcontrat|contrato|derecho a saber", combinado):
        categoria = "Reglamentos y Legal (RIOHS / DS 44)"
    elif re.search(r"check\s*list|lista de chequeo|inspeccion|verificacion|autoevaluacion|auditoria", combinado):
        categoria = "Checklists e Inspecciones"

    formato = detectar_tipo_archivo(tipo_archivo) or detectar_tipo_archivo(nombre) or "DOCX"
    return {
        "rubro": rubro,
        "categoria": categoria,
        "tipo_archivo": formato,
    }


def soporta_editor_nube_interactivo(nombre: str, plantilla_id: int | None = None) -> bool:
    """
    Indica si la plantilla cuenta con uno de los 4 esquemas interactivos del editor
    web (`/documentos/editar/[id]`): Matriz IPER, TMERT, Política SST o Plan de Emergencia.
    """
    if plantilla_id in (1, 2, 3, 4):
        return True
    norm = normalizar_texto_busqueda(nombre)
    return bool(
        re.search(r"\biper\b|\bmiper\b|\btmert\b|politica de seguridad|plan de emergencia", norm)
    )
