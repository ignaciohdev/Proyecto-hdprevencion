"""
Comando de importación masiva para poblar la Biblioteca Documental (+5.000 documentos SST)
desde cualquier carpeta o árbol de subcarpetas en disco local, o vinculando URLs base de un
bucket Cloudflare R2 / S3.

Ejemplos de uso:
  python manage.py importar_documentos "C:\\MisDocumentosSST" --dry-run
  python manage.py importar_documentos "C:\\MisDocumentosSST"
  python manage.py importar_documentos "C:\\MisDocumentosSST" --base-url-remota "https://r2-privado.tudominio.cl/docs" --sin-copiar-local
"""

from collections import Counter
import hashlib
import os
from pathlib import Path
import urllib.parse

from django.core.files import File
from django.core.management.base import BaseCommand, CommandError

from modulo_prevencion.clasificador_documentos import (
    detectar_tipo_archivo,
    inferir_taxonomia_documento,
    limpiar_titulo_archivo,
)
from modulo_prevencion.models import PlantillaMaestra


EXTENSIONES_VALIDAS = {".xlsx", ".xls", ".xlsm", ".docx", ".doc", ".pdf"}
MAX_TAMANO_BYTES = 50 * 1024 * 1024  # 50 MB por documento


class Command(BaseCommand):
    help = (
        "Escanea recursivamente un directorio de documentos SST (.xlsx, .docx, .pdf), "
        "clasifica automáticamente su rubro e industria y los importa de forma idempotente."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "ruta",
            type=str,
            help="Ruta absoluta o relativa de la carpeta raíz con los documentos SST.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Simula la importación mostrando estadísticas por rubro/categoría sin escribir en BD.",
        )
        parser.add_argument(
            "--forzar-rubro",
            type=str,
            default="",
            help="Fuerza un rubro específico para todos los archivos de esta corrida.",
        )
        parser.add_argument(
            "--forzar-categoria",
            type=str,
            default="",
            help="Fuerza una categoría específica para todos los archivos de esta corrida.",
        )
        parser.add_argument(
            "--base-url-remota",
            type=str,
            default="",
            help="Prefijo URL de bucket remoto (ej. Cloudflare R2) para poblar `url_remota` usando la ruta relativa.",
        )
        parser.add_argument(
            "--sin-copiar-local",
            action="store_true",
            help="Cuando se usa `--base-url-remota`, registra solo metadatos y `url_remota` sin duplicar archivos en `MEDIA_ROOT`.",
        )
        parser.add_argument(
            "--limite",
            type=int,
            default=0,
            help="Opcional: procesa solo los primeros N documentos encontrados (útil para pruebas).",
        )

    def handle(self, *args, **options):
        raiz = Path(options["ruta"]).expanduser().resolve()
        if not raiz.exists() or not raiz.is_dir():
            raise CommandError(f"La carpeta especificada no existe o no es un directorio: {raiz}")

        dry_run: bool = bool(options["dry_run"])
        forzar_rubro: str = (options["forzar_rubro"] or "").strip()
        forzar_categoria: str = (options["forzar_categoria"] or "").strip()
        base_url_remota: str = (options["base_url_remota"] or "").strip().rstrip("/")
        sin_copiar_local: bool = bool(options["sin_copiar_local"])
        limite: int = int(options["limite"] or 0)

        if sin_copiar_local and not base_url_remota:
            raise CommandError("`--sin-copiar-local` requiere especificar `--base-url-remota`.")

        self.stdout.write(self.style.NOTICE(f"Escaneando árbol documental en: {raiz} ..."))

        candidatos: list[Path] = []
        omitidos_temp = 0
        omitidos_tamano = 0

        for dirpath, dirnames, filenames in os.walk(raiz):
            # Ignorar carpetas ocultas
            dirnames[:] = [d for d in dirnames if not d.startswith(".") and not d.startswith("__")]
            for fname in sorted(filenames):
                if fname.startswith("~$") or fname.startswith("."):
                    omitidos_temp += 1
                    continue
                ext = os.path.splitext(fname)[1].lower()
                if ext not in EXTENSIONES_VALIDAS:
                    continue
                full_path = Path(dirpath) / fname
                try:
                    size = full_path.stat().st_size
                except OSError:
                    continue
                if size <= 0 or size > MAX_TAMANO_BYTES:
                    omitidos_tamano += 1
                    continue
                candidatos.append(full_path)
                if limite > 0 and len(candidatos) >= limite:
                    break
            if limite > 0 and len(candidatos) >= limite:
                break

        total = len(candidatos)
        if total == 0:
            self.stdout.write(self.style.WARNING("No se encontraron archivos compatibles (.xlsx, .xls, .docx, .doc, .pdf)."))
            return

        conteo_rubros: Counter[str] = Counter()
        conteo_categorias: Counter[str] = Counter()
        conteo_formatos: Counter[str] = Counter()
        creados = 0
        actualizados = 0

        for idx, file_path in enumerate(candidatos, start=1):
            rel_posix = file_path.relative_to(raiz).as_posix()
            rel_dir = os.path.dirname(rel_posix)
            titulo = limpiar_titulo_archivo(file_path.name)
            tipo_detectado = detectar_tipo_archivo(file_path.suffix) or "DOCX"

            tax = inferir_taxonomia_documento(titulo, rel_dir, tipo_detectado)
            rubro_final = forzar_rubro or tax["rubro"]
            categoria_final = forzar_categoria or tax["categoria"]
            formato_final = tax["tipo_archivo"]
            size_bytes = int(file_path.stat().st_size)

            # Clave estable hasta 200 caracteres
            if len(rel_posix) <= 190:
                ref_key = rel_posix
            else:
                digest = hashlib.sha256(rel_posix.encode("utf-8")).hexdigest()[:16]
                ref_key = f"{rel_posix[:170]}__{digest}"

            conteo_rubros[rubro_final] += 1
            conteo_categorias[categoria_final] += 1
            conteo_formatos[formato_final] += 1

            if dry_run:
                continue

            url_remota = ""
            if base_url_remota:
                encoded_rel = "/".join(urllib.parse.quote(part) for part in rel_posix.split("/"))
                url_remota = f"{base_url_remota}/{encoded_rel}"

            existente = PlantillaMaestra.objects.filter(codigo_referencia=ref_key).first()
            if existente:
                existente.nombre = titulo
                existente.tipo_archivo = formato_final
                existente.rubro = rubro_final
                existente.categoria = categoria_final
                existente.tamano_bytes = size_bytes
                if url_remota:
                    existente.url_remota = url_remota
                if not sin_copiar_local and not existente.archivo_fuente:
                    safe_dest = f"{hashlib.md5(ref_key.encode('utf-8')).hexdigest()[:10]}_{file_path.name}"
                    with open(file_path, "rb") as fh:
                        existente.archivo_fuente.save(safe_dest, File(fh), save=False)
                existente.save()
                actualizados += 1
            else:
                nueva = PlantillaMaestra(
                    nombre=titulo,
                    tipo_archivo=formato_final,
                    rubro=rubro_final,
                    categoria=categoria_final,
                    codigo_referencia=ref_key,
                    tamano_bytes=size_bytes,
                    url_remota=url_remota,
                )
                if not sin_copiar_local:
                    safe_dest = f"{hashlib.md5(ref_key.encode('utf-8')).hexdigest()[:10]}_{file_path.name}"
                    with open(file_path, "rb") as fh:
                        nueva.archivo_fuente.save(safe_dest, File(fh), save=False)
                nueva.save()
                creados += 1

            if idx % 250 == 0 or idx == total:
                self.stdout.write(f"  Progreso: [{idx}/{total}] procesados (creados={creados}, actualizados={actualizados})")

        modo_txt = "[SIMULACIÓN DRY-RUN]" if dry_run else "[IMPORTACIÓN COMPLETADA]"
        self.stdout.write(self.style.SUCCESS(f"\n{modo_txt} Total archivos válidos detectados: {total}"))
        if omitidos_temp or omitidos_tamano:
            self.stdout.write(f"  Archivos omitidos: temporales={omitidos_temp}, vacíos/>50MB={omitidos_tamano}")
        if not dry_run:
            self.stdout.write(self.style.SUCCESS(f"  Registros nuevos: {creados} | Actualizados: {actualizados}"))

        self.stdout.write("\nDistribución por Formato:")
        for k, v in conteo_formatos.most_common():
            self.stdout.write(f"  - {k}: {v}")

        self.stdout.write("\nDistribución por Rubro:")
        for k, v in conteo_rubros.most_common():
            self.stdout.write(f"  - {k}: {v}")

        self.stdout.write("\nDistribución por Categoría:")
        for k, v in conteo_categorias.most_common():
            self.stdout.write(f"  - {k}: {v}")
