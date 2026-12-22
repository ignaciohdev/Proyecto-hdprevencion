"""
Motor central de los 6 Planes Oficiales, Control de Cuotas por Funcionalidad
y Periodicidad de Descargas (Mensual vs Semanal).
"""

from datetime import timedelta
from typing import Any, Optional

from django.db import transaction
from django.utils import timezone
from rest_framework import exceptions, status
from rest_framework.response import Response

from .models import (
    ActaSesionCPHS,
    CentroTrabajo,
    ComiteParitario,
    ContadorDescargas,
    Contratista,
    DenunciaLeyKarin,
    DocumentoContratista,
    DocumentoUsuario,
    Empresa,
    EntregaEPP,
    Inspeccion,
    InvestigacionAccidente,
    ItemMatrizRiesgo,
    MatrizLegal,
    MatrizRiesgoMiper,
    Plan,
    RegistroCapacitacion,
    ReporteRiesgo,
    SugerenciaLaboral,
    Suscripcion,
    Trabajador,
    TrabajadorSubcontratado,
)


def _ventana_fundador_default():
    return timezone.now() + timedelta(days=90)


def obtener_catalogo_planes_oficiales() -> list[dict[str, Any]]:
    """
    Retorna la definición maestra de la escalera de 6 planes comerciales.
    -1 en `limites` representa acceso ilimitado (exclusivo de Enterprise $149.990).
    """
    return [
        {
            'codigo': 'basico',
            'nombre': 'Plan Gratis',
            'descripcion_corta': 'Explora los +5.000 documentos con 10 descargas mensuales y recorre el software SST en modo vitrina.',
            'precio': 0.00,
            'periodo_descargas': Plan.PERIODO_MENSUAL,
            'limite_semanal': 10,
            'modo_sst': Plan.MODO_VITRINA,
            'es_plan_fundador': False,
            'disponible_hasta': None,
            'contratable_ahora': True,
            'edicion_nube': False,
            'marca_agua': True,
            'marca_blanca': False,
            'asientos': 1,
            'acceso_servicios': False,
            'limites': {
                'max_copias_nube': 0,
                'max_empresas': 0,
                'max_faenas_por_empresa': 0,
                'max_trabajadores_total': 0,
                'max_trabajadores_por_empresa': 0,
                'max_miper_por_empresa': 0,
                'max_peligros_por_miper': 0,
                'max_matriz_legal_por_empresa': 0,
                'max_comites_cphs': 0,
                'max_actas_cphs_anio': 0,
                'max_entregas_epp_mes': 0,
                'max_charlas_qr_mes': 0,
                'max_firmas_por_charla': 0,
                'max_hallazgos_mes': 0,
                'max_fotos_hallazgos_mes': 0,
                'max_inspecciones_mes': 0,
                'max_accidentes_anio': 0,
                'max_contratistas': 0,
                'max_trabajadores_subcontratados': 0,
                'max_pdfs_contratistas': 0,
                'max_empresas_karin': 0,
                'max_denuncias_karin_anio': 0,
                'max_sugerencias_mes': 0,
            },
        },
        {
            'codigo': 'fundador',
            'nombre': 'Plan Fundador',
            'descripcion_corta': 'Oferta exclusiva primeros 3 meses: 100 descargas semanales + acceso Demo Beta a módulos SST con voz directa en mejoras.',
            'precio': 10000.00,
            'periodo_descargas': Plan.PERIODO_SEMANAL,
            'limite_semanal': 100,
            'modo_sst': Plan.MODO_DEMO_FUNDADOR,
            'es_plan_fundador': True,
            'disponible_hasta': _ventana_fundador_default(),
            'contratable_ahora': True,
            'edicion_nube': True,
            'marca_agua': True,
            'marca_blanca': False,
            'asientos': 1,
            'acceso_servicios': False,
            'limites': {
                'max_copias_nube': 5,
                'max_empresas': 3,
                'max_faenas_por_empresa': 1,
                'max_trabajadores_total': 30,
                'max_trabajadores_por_empresa': 15,
                'max_miper_por_empresa': 1,
                'max_peligros_por_miper': 15,
                'max_matriz_legal_por_empresa': 1,
                'max_comites_cphs': 1,
                'max_actas_cphs_anio': 2,
                'max_entregas_epp_mes': 10,
                'max_charlas_qr_mes': 3,
                'max_firmas_por_charla': 15,
                'max_hallazgos_mes': 10,
                'max_fotos_hallazgos_mes': 0,
                'max_inspecciones_mes': 3,
                'max_accidentes_anio': 2,
                'max_contratistas': 2,
                'max_trabajadores_subcontratados': 10,
                'max_pdfs_contratistas': 0,
                'max_empresas_karin': 1,
                'max_denuncias_karin_anio': 3,
                'max_sugerencias_mes': 10,
            },
        },
        {
            'codigo': 'profesional',
            'nombre': 'Plan Profesional',
            'descripcion_corta': 'Operación SST oficial para PYMEs y asesores en crecimiento con 150 descargas semanales y almacenamiento de evidencias.',
            'precio': 15990.00,
            'periodo_descargas': Plan.PERIODO_SEMANAL,
            'limite_semanal': 150,
            'modo_sst': Plan.MODO_OPERATIVO,
            'es_plan_fundador': False,
            'disponible_hasta': None,
            'contratable_ahora': True,
            'edicion_nube': True,
            'marca_agua': False,
            'marca_blanca': False,
            'asientos': 1,
            'acceso_servicios': True,
            'limites': {
                'max_copias_nube': 15,
                'max_empresas': 5,
                'max_faenas_por_empresa': 2,
                'max_trabajadores_total': 100,
                'max_trabajadores_por_empresa': 40,
                'max_miper_por_empresa': 2,
                'max_peligros_por_miper': 45,
                'max_matriz_legal_por_empresa': 2,
                'max_comites_cphs': 2,
                'max_actas_cphs_anio': 12,
                'max_entregas_epp_mes': 50,
                'max_charlas_qr_mes': 12,
                'max_firmas_por_charla': 35,
                'max_hallazgos_mes': 40,
                'max_fotos_hallazgos_mes': 25,
                'max_inspecciones_mes': 15,
                'max_accidentes_anio': 10,
                'max_contratistas': 5,
                'max_trabajadores_subcontratados': 40,
                'max_pdfs_contratistas': 25,
                'max_empresas_karin': 2,
                'max_denuncias_karin_anio': 10,
                'max_sugerencias_mes': 50,
            },
        },
        {
            'codigo': 'expert',
            'nombre': 'Plan Expert',
            'descripcion_corta': 'Capacidad avanzada para prevencionistas senior e industrias con 250 descargas semanales y amplia cobertura multi-faena.',
            'precio': 29990.00,
            'periodo_descargas': Plan.PERIODO_SEMANAL,
            'limite_semanal': 250,
            'modo_sst': Plan.MODO_OPERATIVO,
            'es_plan_fundador': False,
            'disponible_hasta': None,
            'contratable_ahora': True,
            'edicion_nube': True,
            'marca_agua': False,
            'marca_blanca': False,
            'asientos': 1,
            'acceso_servicios': True,
            'limites': {
                'max_copias_nube': 30,
                'max_empresas': 12,
                'max_faenas_por_empresa': 4,
                'max_trabajadores_total': 300,
                'max_trabajadores_por_empresa': 100,
                'max_miper_por_empresa': 4,
                'max_peligros_por_miper': 120,
                'max_matriz_legal_por_empresa': 4,
                'max_comites_cphs': 5,
                'max_actas_cphs_anio': 24,
                'max_entregas_epp_mes': 150,
                'max_charlas_qr_mes': 30,
                'max_firmas_por_charla': 80,
                'max_hallazgos_mes': 100,
                'max_fotos_hallazgos_mes': 80,
                'max_inspecciones_mes': 40,
                'max_accidentes_anio': 25,
                'max_contratistas': 15,
                'max_trabajadores_subcontratados': 120,
                'max_pdfs_contratistas': 80,
                'max_empresas_karin': 8,
                'max_denuncias_karin_anio': 30,
                'max_sugerencias_mes': 150,
            },
        },
        {
            'codigo': 'corporativo',
            'nombre': 'Plan Corporativo',
            'descripcion_corta': 'Diseñado para departamentos SST y consultoras: 4 asientos de equipo, Marca Blanca, 500 descargas semanales y hasta 35 empresas.',
            'precio': 79990.00,
            'periodo_descargas': Plan.PERIODO_SEMANAL,
            'limite_semanal': 500,
            'modo_sst': Plan.MODO_OPERATIVO,
            'es_plan_fundador': False,
            'disponible_hasta': None,
            'contratable_ahora': True,
            'edicion_nube': True,
            'marca_agua': False,
            'marca_blanca': True,
            'asientos': 4,
            'acceso_servicios': True,
            'limites': {
                'max_copias_nube': 80,
                'max_empresas': 35,
                'max_faenas_por_empresa': 10,
                'max_trabajadores_total': 1000,
                'max_trabajadores_por_empresa': 300,
                'max_miper_por_empresa': 10,
                'max_peligros_por_miper': 300,
                'max_matriz_legal_por_empresa': 10,
                'max_comites_cphs': 15,
                'max_actas_cphs_anio': 60,
                'max_entregas_epp_mes': 500,
                'max_charlas_qr_mes': 100,
                'max_firmas_por_charla': 200,
                'max_hallazgos_mes': 300,
                'max_fotos_hallazgos_mes': 250,
                'max_inspecciones_mes': 120,
                'max_accidentes_anio': 80,
                'max_contratistas': 40,
                'max_trabajadores_subcontratados': 400,
                'max_pdfs_contratistas': 250,
                'max_empresas_karin': 35,
                'max_denuncias_karin_anio': 100,
                'max_sugerencias_mes': 500,
            },
        },
        {
            'codigo': 'enterprise',
            'nombre': 'Plan Enterprise',
            'descripcion_corta': 'Máxima potencia sin restricciones: 8 asientos multi-usuario, Marca Blanca y acceso 100% ilimitado a descargas y módulos SST.',
            'precio': 149990.00,
            'periodo_descargas': Plan.PERIODO_SEMANAL,
            'limite_semanal': 999999,
            'modo_sst': Plan.MODO_OPERATIVO,
            'es_plan_fundador': False,
            'disponible_hasta': None,
            'contratable_ahora': True,
            'edicion_nube': True,
            'marca_agua': False,
            'marca_blanca': True,
            'asientos': 8,
            'acceso_servicios': True,
            'limites': {
                'max_copias_nube': -1,
                'max_empresas': -1,
                'max_faenas_por_empresa': -1,
                'max_trabajadores_total': -1,
                'max_trabajadores_por_empresa': -1,
                'max_miper_por_empresa': -1,
                'max_peligros_por_miper': -1,
                'max_matriz_legal_por_empresa': -1,
                'max_comites_cphs': -1,
                'max_actas_cphs_anio': -1,
                'max_entregas_epp_mes': -1,
                'max_charlas_qr_mes': -1,
                'max_firmas_por_charla': -1,
                'max_hallazgos_mes': -1,
                'max_fotos_hallazgos_mes': -1,
                'max_inspecciones_mes': -1,
                'max_accidentes_anio': -1,
                'max_contratistas': -1,
                'max_trabajadores_subcontratados': -1,
                'max_pdfs_contratistas': -1,
                'max_empresas_karin': -1,
                'max_denuncias_karin_anio': -1,
                'max_sugerencias_mes': -1,
            },
        },
    ]


def obtener_definicion_plan_basico() -> dict[str, Any]:
    return obtener_catalogo_planes_oficiales()[0]


def asegurar_planes_oficiales(preservar_fechas_fundador: bool = True) -> list[Plan]:
    """
    Crea o actualiza los 6 planes oficiales y migra suscripciones heredadas
    del antiguo código `consultora` hacia `corporativo`.
    """
    planes_creados: list[Plan] = []
    catalogo = obtener_catalogo_planes_oficiales()

    with transaction.atomic():
        for p_info in catalogo:
            existente = Plan.objects.filter(codigo=p_info['codigo']).first()
            defaults = {k: v for k, v in p_info.items() if k != 'codigo'}
            if preservar_fechas_fundador and existente and existente.es_plan_fundador and existente.disponible_hasta:
                defaults['disponible_hasta'] = existente.disponible_hasta

            plan, _ = Plan.objects.update_or_create(
                codigo=p_info['codigo'],
                defaults=defaults,
            )
            planes_creados.append(plan)

        # Migrar plan heredado `consultora` -> `corporativo` si existía en BD previa
        plan_legacy = Plan.objects.filter(codigo='consultora').first()
        plan_corp = Plan.objects.filter(codigo='corporativo').first()
        if plan_legacy and plan_corp:
            Suscripcion.objects.filter(plan=plan_legacy).update(plan=plan_corp)
            if not plan_legacy.suscripciones.exists() and not plan_legacy.transacciones_pago.exists():
                plan_legacy.delete()

    return planes_creados


def obtener_owner_grupo(usuario: Any) -> Any:
    return usuario.cuenta_padre if getattr(usuario, 'cuenta_padre_id', None) else usuario


def obtener_usuarios_grupo_plan(usuario: Any) -> list[Any]:
    owner = obtener_owner_grupo(usuario)
    return [owner] + list(owner.cuentas_hijas.all())


def obtener_suscripcion_efectiva(usuario: Any) -> Optional[Suscripcion]:
    """
    Retorna la suscripción vigente del usuario (o su cuenta padre).
    Si una suscripción pagada superó su `fecha_vencimiento`, la marca `IMPAGA`
    y activa automáticamente el Plan Gratis (`basico`) de respaldo.
    """
    owner = obtener_owner_grupo(usuario)
    sub = (
        owner.suscripciones
        .filter(estado=Suscripcion.ESTADO_ACTIVA)
        .select_related('plan')
        .order_by('-fecha_inicio', '-id')
        .first()
    )
    if not sub:
        return None

    ahora = timezone.now()
    if sub.fecha_vencimiento and ahora > sub.fecha_vencimiento and float(sub.plan.precio) > 0:
        with transaction.atomic():
            sub.estado = Suscripcion.ESTADO_IMPAGA
            sub.save(update_fields=['estado'])
            def_basico = obtener_definicion_plan_basico()
            plan_basico, _ = Plan.objects.get_or_create(
                codigo='basico',
                defaults={k: v for k, v in def_basico.items() if k != 'codigo'},
            )
            nueva_sub = Suscripcion.objects.create(
                usuario=owner,
                plan=plan_basico,
                estado=Suscripcion.ESTADO_ACTIVA,
                fecha_inicio=ahora,
                fecha_vencimiento=None,
            )
            return nueva_sub

    return sub


def _debe_reiniciar_contador(contador: ContadorDescargas, periodo: str, ahora: Any) -> bool:
    if not contador.fecha_ultima_descarga:
        return False
    prev = timezone.localtime(contador.fecha_ultima_descarga)
    curr = timezone.localtime(ahora)
    if periodo == Plan.PERIODO_MENSUAL:
        return (curr.year, curr.month) != (prev.year, prev.month)
    return (curr.isocalendar()[0], curr.isocalendar()[1]) != (prev.isocalendar()[0], prev.isocalendar()[1])


def obtener_estado_descargas(usuario: Any) -> dict[str, Any]:
    owner = obtener_owner_grupo(usuario)
    sub = obtener_suscripcion_efectiva(owner)
    periodo = sub.plan.periodo_descargas if sub and sub.plan else Plan.PERIODO_MENSUAL
    limite = sub.plan.limite_semanal if sub and sub.plan else 10

    contador, _ = ContadorDescargas.objects.get_or_create(usuario=owner)
    ahora = timezone.now()
    if _debe_reiniciar_contador(contador, periodo, ahora) and contador.descargas_semanales > 0:
        contador.descargas_semanales = 0
        contador.save(update_fields=['descargas_semanales'])

    ilimitado = limite >= 999999
    return {
        'descargas_semanales': contador.descargas_semanales,
        'descargas_utilizadas': contador.descargas_semanales,
        'limite_periodo': limite,
        'periodo': periodo,
        'ilimitado': ilimitado,
        'fecha_ultima_descarga': contador.fecha_ultima_descarga,
    }


def validar_y_registrar_descarga_plan(usuario: Any) -> Optional[Response]:
    """
    Valida y descuenta 1 descarga del cupo mensual (Plan Gratis: 10/mes)
    o semanal (Planes Pagos: 100 a 500/sem o Ilimitado en Enterprise).
    Retorna `None` si puede descargar, o un objeto `Response(403)` si alcanzó el límite.
    """
    if getattr(usuario, 'is_superuser', False) or getattr(usuario, 'is_staff', False):
        return None

    owner = obtener_owner_grupo(usuario)
    sub = obtener_suscripcion_efectiva(owner)
    if not sub:
        return Response(
            {"error": "No tienes una suscripción activa registrada."},
            status=status.HTTP_403_FORBIDDEN,
        )

    plan = sub.plan
    ahora = timezone.now()

    with transaction.atomic():
        contador, _ = ContadorDescargas.objects.select_for_update().get_or_create(usuario=owner)
        if _debe_reiniciar_contador(contador, plan.periodo_descargas, ahora):
            contador.descargas_semanales = 0

        if plan.limite_semanal < 999999 and contador.descargas_semanales >= plan.limite_semanal:
            etiqueta_periodo = "mensuales" if plan.periodo_descargas == Plan.PERIODO_MENSUAL else "semanales"
            return Response(
                {
                    "error": (
                        f"Has alcanzado tu cupo de {plan.limite_semanal} descargas {etiqueta_periodo} "
                        f"en {plan.nombre}. Actualiza tu plan para seguir descargando documentos al instante."
                    ),
                    "code": "DOWNLOAD_QUOTA_EXCEEDED",
                    "plan_actual": plan.codigo,
                    "limite": plan.limite_semanal,
                    "periodo": plan.periodo_descargas,
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        contador.descargas_semanales += 1
        contador.fecha_ultima_descarga = ahora
        contador.save(update_fields=['descargas_semanales', 'fecha_ultima_descarga'])

    return None


def _raise_limite_plan(plan: Plan, detalle: str, recurso: str, limite: int, actual: int) -> None:
    raise exceptions.PermissionDenied(
        detail={
            "detail": detalle,
            "error": detalle,
            "code": "PLAN_QUOTA_EXCEEDED",
            "recurso": recurso,
            "limite": limite,
            "actual": actual,
            "plan_actual": plan.codigo,
            "plan_nombre": plan.nombre,
            "modo_sst": plan.modo_sst,
        }
    )


def verificar_cuota_sst(
    usuario: Any,
    recurso: str,
    *,
    empresa: Any = None,
    matriz: Any = None,
    registro_cap: Any = None,
    tiene_foto: bool = False,
    tiene_pdf: bool = False,
) -> None:
    """
    Aplica el Modo Vitrina (Plan Gratis) y las cuotas cuantitativas de la matriz
    `Plan.limites` en todos los módulos operativos SST.
    Los superusuarios, staff y planes sin restricción (`-1` o `limites` vacío en fixtures de test) pasan directo.
    """
    if not usuario or getattr(usuario, 'is_superuser', False) or getattr(usuario, 'is_staff', False):
        return

    sub = obtener_suscripcion_efectiva(usuario)
    if not sub or not sub.plan:
        return

    plan = sub.plan

    # 1. Bloqueo de Modo Vitrina (Plan Gratis $0: puede ver todas las pantallas, pero no crear/operar)
    if plan.modo_sst == Plan.MODO_VITRINA:
        raise exceptions.PermissionDenied(
            detail={
                "detail": (
                    f"Estás explorando este módulo en Modo Vitrina ({plan.nombre}). "
                    "Adquiere el Plan Fundador ($10.000/mes) o un plan superior para habilitar la operación."
                ),
                "error": (
                    f"Función bloqueada en {plan.nombre} (Modo Vitrina). "
                    "Actualiza al Plan Fundador ($10.000/mes) para activar este módulo."
                ),
                "code": "MODO_VITRINA_BLOQUEADO",
                "recurso": recurso,
                "plan_actual": plan.codigo,
                "plan_nombre": plan.nombre,
                "modo_sst": plan.modo_sst,
            }
        )

    limites: dict[str, Any] = plan.limites or {}
    if not limites:
        return

    grupo = obtener_usuarios_grupo_plan(usuario)
    ahora = timezone.localtime(timezone.now())
    inicio_mes = ahora.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    inicio_anio = ahora.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)

    def check_tope(clave: str, conteo_actual: int, nombre_legible: str) -> None:
        tope = limites.get(clave)
        if tope is None or tope == -1:
            return
        if conteo_actual >= int(tope):
            _raise_limite_plan(
                plan,
                (
                    f"Has alcanzado el límite de {tope} {nombre_legible} incluido en tu {plan.nombre}. "
                    "Actualiza al siguiente plan para ampliar tu capacidad operativa."
                ),
                clave,
                int(tope),
                conteo_actual,
            )

    if recurso == 'empresa':
        check_tope('max_empresas', Empresa.objects.filter(prevencionista__in=grupo).count(), 'empresas registradas')

    elif recurso == 'centro_trabajo':
        if empresa is not None:
            check_tope(
                'max_faenas_por_empresa',
                CentroTrabajo.objects.filter(empresa=empresa).count(),
                'faenas o centros de trabajo por empresa',
            )

    elif recurso == 'trabajador':
        check_tope(
            'max_trabajadores_total',
            Trabajador.objects.filter(empresa__prevencionista__in=grupo).count(),
            'trabajadores totales en tu cuenta',
        )
        if empresa is not None:
            check_tope(
                'max_trabajadores_por_empresa',
                Trabajador.objects.filter(empresa=empresa).count(),
                'trabajadores en esta empresa',
            )

    elif recurso == 'matriz_miper':
        if empresa is not None:
            check_tope(
                'max_miper_por_empresa',
                MatrizRiesgoMiper.objects.filter(empresa=empresa).count(),
                'matrices MIPER en esta empresa',
            )

    elif recurso == 'item_miper':
        if matriz is not None:
            check_tope(
                'max_peligros_por_miper',
                ItemMatrizRiesgo.objects.filter(matriz=matriz).count(),
                'filas de peligros evaluados en esta matriz MIPER',
            )

    elif recurso == 'matriz_legal':
        if empresa is not None:
            check_tope(
                'max_matriz_legal_por_empresa',
                MatrizLegal.objects.filter(empresa=empresa).count(),
                'matrices legales en esta empresa',
            )

    elif recurso == 'comite_cphs':
        check_tope(
            'max_comites_cphs',
            ComiteParitario.objects.filter(empresa__prevencionista__in=grupo).count(),
            'Comités Paritarios (CPHS) activos',
        )

    elif recurso == 'acta_cphs':
        check_tope(
            'max_actas_cphs_anio',
            ActaSesionCPHS.objects.filter(
                comite__empresa__prevencionista__in=grupo,
                fecha_hora_sesion__year=ahora.year,
            ).count(),
            'actas de sesión CPHS en el año',
        )

    elif recurso == 'entrega_epp':
        check_tope(
            'max_entregas_epp_mes',
            EntregaEPP.objects.filter(
                empresa__prevencionista__in=grupo,
                fecha_hora_entrega__gte=inicio_mes,
            ).count(),
            'entregas de EPP/RIOHS firmadas este mes',
        )

    elif recurso == 'charla_qr':
        check_tope(
            'max_charlas_qr_mes',
            RegistroCapacitacion.objects.filter(
                usuario__in=grupo,
                fecha_creacion__gte=inicio_mes,
            ).count(),
            'charlas o capacitaciones con QR este mes',
        )

    elif recurso == 'firma_charla':
        if registro_cap is not None:
            firmas_actuales = len(registro_cap.asistentes or [])
            check_tope('max_firmas_por_charla', firmas_actuales, 'firmas de asistentes en esta charla')

    elif recurso == 'hallazgo':
        check_tope(
            'max_hallazgos_mes',
            ReporteRiesgo.objects.filter(
                usuario__in=grupo,
                fecha_creacion__gte=inicio_mes,
            ).count(),
            'hallazgos o reportes de riesgo este mes',
        )
        if tiene_foto:
            tope_fotos = limites.get('max_fotos_hallazgos_mes')
            if tope_fotos == 0:
                _raise_limite_plan(
                    plan,
                    (
                        f"El almacenamiento de evidencia fotográfica en la nube no está habilitado en {plan.nombre}. "
                        "Puedes registrar el hallazgo sin foto o subir al Plan Profesional ($15.990/mes)."
                    ),
                    'max_fotos_hallazgos_mes',
                    0,
                    0,
                )
            elif tope_fotos is not None and tope_fotos != -1:
                fotos_mes = ReporteRiesgo.objects.filter(
                    usuario__in=grupo,
                    fecha_creacion__gte=inicio_mes,
                ).exclude(foto_evidencia__isnull=True).exclude(foto_evidencia='').count()
                check_tope('max_fotos_hallazgos_mes', fotos_mes, 'evidencias fotográficas almacenadas este mes')

    elif recurso == 'inspeccion':
        check_tope(
            'max_inspecciones_mes',
            Inspeccion.objects.filter(
                usuario__in=grupo,
                fecha__year=ahora.year,
                fecha__month=ahora.month,
            ).count(),
            'checklists de inspección ejecutados este mes',
        )

    elif recurso == 'accidente':
        check_tope(
            'max_accidentes_anio',
            InvestigacionAccidente.objects.filter(
                usuario__in=grupo,
                fecha_creacion__gte=inicio_anio,
            ).count(),
            'investigaciones de accidentes en el año',
        )

    elif recurso == 'contratista':
        check_tope(
            'max_contratistas',
            Contratista.objects.filter(usuario__in=grupo).count(),
            'empresas contratistas acreditadas',
        )

    elif recurso == 'trabajador_subcontratado':
        check_tope(
            'max_trabajadores_subcontratados',
            TrabajadorSubcontratado.objects.filter(contratista__usuario__in=grupo).count(),
            'trabajadores subcontratados registrados',
        )

    elif recurso == 'documento_contratista':
        if tiene_pdf:
            tope_pdfs = limites.get('max_pdfs_contratistas')
            if tope_pdfs == 0:
                _raise_limite_plan(
                    plan,
                    (
                        f"La subida de archivos PDF (F30/F30-1) a la nube no está incluida en {plan.nombre}. "
                        "Puedes controlar las fechas de vencimiento sin adjuntar PDF o subir al Plan Profesional ($15.990/mes)."
                    ),
                    'max_pdfs_contratistas',
                    0,
                    0,
                )
            elif tope_pdfs is not None and tope_pdfs != -1:
                pdfs_actuales = (
                    DocumentoContratista.objects
                    .filter(contratista__usuario__in=grupo)
                    .exclude(archivo__isnull=True)
                    .exclude(archivo='')
                    .count()
                )
                check_tope('max_pdfs_contratistas', pdfs_actuales, 'documentos PDF de contratistas almacenados')

    elif recurso == 'denuncia_karin':
        if empresa is not None:
            tope_emp_karin = limites.get('max_empresas_karin')
            if tope_emp_karin is not None and tope_emp_karin != -1:
                empresas_con_karin = set(
                    DenunciaLeyKarin.objects
                    .filter(empresa__prevencionista__in=grupo)
                    .values_list('empresa_id', flat=True)
                )
                if empresa.id not in empresas_con_karin and len(empresas_con_karin) >= int(tope_emp_karin):
                    _raise_limite_plan(
                        plan,
                        f"Tu {plan.nombre} habilita el Canal Ley Karin hasta en {tope_emp_karin} empresa(s). Sube de plan para cubrir más empresas.",
                        'max_empresas_karin',
                        int(tope_emp_karin),
                        len(empresas_con_karin),
                    )
        check_tope(
            'max_denuncias_karin_anio',
            DenunciaLeyKarin.objects.filter(
                empresa__prevencionista__in=grupo,
                fecha_hora_ingreso__gte=inicio_anio,
            ).count(),
            'expedientes en el Canal Ley Karin durante el año',
        )

    elif recurso == 'sugerencia_buzon':
        check_tope(
            'max_sugerencias_mes',
            SugerenciaLaboral.objects.filter(
                empresa__prevencionista__in=grupo,
                fecha_creacion__gte=inicio_mes,
            ).count(),
            'sugerencias de buzón recibidas este mes',
        )
