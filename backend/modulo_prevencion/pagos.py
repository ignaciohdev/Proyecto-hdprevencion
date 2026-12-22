"""
Integración Dual de Pasarelas de Pago (Mercado Pago Chile + AstroPay) con
verificación criptográfica HMAC-SHA256 de Webhooks e idempotencia transaccional.

Cumple con PCI-DSS (Zero-PAN: ningún dato de tarjeta pasa por el servidor)
y con la Ley N° 21.719 (minimización de datos y trazabilidad en AuditLogEventoSeguridad).
"""

from datetime import timedelta
import hashlib
import hmac
import json
from typing import Any, Optional, Tuple
import urllib.error
import urllib.request
import uuid

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .auditoria import registrar_evento_seguridad
from .models import (
    AuditLogEventoSeguridad,
    Plan,
    Suscripcion,
    TransaccionPago,
    Usuario,
)
from .planes_cuotas import obtener_owner_grupo


def _obtener_frontend_base_url(request=None) -> str:
    cfg = getattr(settings, 'FRONTEND_URL', '') or ''
    if cfg.strip():
        return cfg.strip().rstrip('/')
    if request is not None:
        origin = request.META.get('HTTP_ORIGIN', '').strip()
        if origin:
            return origin.rstrip('/')
    return 'http://localhost:3000'


def _obtener_backend_base_url(request=None) -> str:
    cfg = getattr(settings, 'BACKEND_PUBLIC_URL', '') or ''
    if cfg.strip():
        return cfg.strip().rstrip('/')
    if request is not None:
        return request.build_absolute_uri('/').rstrip('/')
    return 'http://localhost:8000'


def verificar_firma_webhook_mercadopago(
    *,
    x_signature: str,
    x_request_id: str,
    data_id: str,
    webhook_secret: str,
) -> bool:
    """
    Valida el encabezado `x-signature` (`ts=...,v1=...`) enviado por Mercado Pago
    aplicando HMAC-SHA256 sobre el manifiesto oficial `id:...;request-id:...;ts:...;`.
    """
    if not x_signature or not webhook_secret:
        return False

    partes: dict[str, str] = {}
    for segmento in x_signature.split(','):
        if '=' in segmento:
            k, v = segmento.split('=', 1)
            partes[k.strip()] = v.strip()

    ts = partes.get('ts', '')
    v1 = partes.get('v1', '')
    if not ts or not v1:
        return False

    # Mercado Pago exige data.id en minúsculas si es alfanumérico
    clean_id = (data_id or '').strip().lower()
    manifest_parts: list[str] = []
    if clean_id:
        manifest_parts.append(f"id:{clean_id};")
    if x_request_id:
        manifest_parts.append(f"request-id:{x_request_id.strip()};")
    manifest_parts.append(f"ts:{ts};")
    manifest = "".join(manifest_parts)

    expected = hmac.new(
        webhook_secret.encode('utf-8'),
        manifest.encode('utf-8'),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected.lower(), v1.lower())


def verificar_firma_webhook_astropay(
    *,
    raw_body: bytes,
    signature_header: str,
    secret_key: str,
) -> bool:
    """
    Valida el encabezado `Signature` de AstroPay calculando HMAC-SHA256
    sobre el cuerpo crudo del callback con `ASTROPAY_SECRET_KEY`.
    """
    if not signature_header or not secret_key or raw_body is None:
        return False

    expected = hmac.new(
        secret_key.encode('utf-8'),
        raw_body,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected.lower(), signature_header.strip().lower())


def consultar_pago_mercadopago(payment_id: str, access_token: str) -> dict[str, Any]:
    """Consulta de servidor a servidor el estado real de un pago en Mercado Pago."""
    url = f"https://api.mercadopago.com/v1/payments/{payment_id}"
    req = urllib.request.Request(
        url,
        headers={
            'Authorization': f'Bearer {access_token}',
            'Accept': 'application/json',
        },
        method='GET',
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode('utf-8'))


def crear_preferencia_mercadopago(
    *,
    tx: TransaccionPago,
    owner: Any,
    access_token: str,
    frontend_base: str,
    backend_base: str,
) -> Tuple[str, str, bool]:
    """
    Crea una preferencia Checkout Pro en CLP en Mercado Pago.
    Retorna `(checkout_url, preference_id, es_sandbox)`.
    """
    es_sandbox = access_token.startswith('TEST-')
    back_url = f"{frontend_base}/panel/planes?tx={tx.uuid}&pasarela=MERCADOPAGO"
    payload: dict[str, Any] = {
        "items": [
            {
                "id": tx.plan.codigo,
                "title": f"HD Prevención - {tx.plan.nombre} (30 días)",
                "description": tx.plan.descripcion_corta or f"Suscripción mensual {tx.plan.nombre}",
                "category_id": "services",
                "quantity": 1,
                "currency_id": "CLP",
                "unit_price": int(round(float(tx.monto_clp))),
            }
        ],
        "payer": {
            "email": owner.email or f"{owner.username}@clientes.hdprevencion.cl",
        },
        "external_reference": str(tx.uuid),
        "back_urls": {
            "success": back_url,
            "pending": back_url,
            "failure": back_url,
        },
        "statement_descriptor": "HDPREVENCION",
    }

    # Mercado Pago rechaza auto_return o notification_url si apuntan a localhost HTTP
    if frontend_base.startswith('https://'):
        payload["auto_return"] = "approved"
    if backend_base.startswith('https://'):
        payload["notification_url"] = f"{backend_base}/api/pagos/webhook/mercadopago/"

    body_bytes = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(
        "https://api.mercadopago.com/checkout/preferences",
        data=body_bytes,
        headers={
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Idempotency-Key': str(tx.uuid),
        },
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        data = json.loads(resp.read().decode('utf-8'))

    pref_id = str(data.get('id') or '')
    checkout_url = data.get('sandbox_init_point') if es_sandbox else data.get('init_point')
    if not checkout_url:
        checkout_url = data.get('init_point') or data.get('sandbox_init_point') or ''
    return checkout_url, pref_id, es_sandbox


def crear_checkout_astropay(
    *,
    tx: TransaccionPago,
    owner: Any,
    api_key: str,
    secret_key: str,
    env: str,
    frontend_base: str,
    backend_base: str,
) -> Tuple[str, str, bool]:
    """
    Crea una intención de pago Hosted Checkout en AstroPay Merchant API.
    Retorna `(checkout_url, deposit_external_id, es_sandbox)`.
    """
    es_sandbox = env != 'production'
    api_base = (
        "https://onetouch-api-sandbox.astropay.com"
        if es_sandbox
        else "https://onetouch-api.astropay.com"
    )

    payload = {
        "amount": int(round(float(tx.monto_clp))),
        "currency": "CLP",
        "country": "CL",
        "merchant_deposit_id": str(tx.uuid),
        "callback_url": f"{backend_base}/api/pagos/webhook/astropay/",
        "redirect_url": f"{frontend_base}/panel/planes?tx={tx.uuid}&pasarela=ASTROPAY",
        "user": {
            "merchant_user_id": str(owner.uuid),
            "email": owner.email or None,
        },
        "product": {
            "mcc": "7372",
            "merchant_code": tx.plan.codigo,
            "description": f"Suscripción 30 días {tx.plan.nombre}",
        },
    }
    raw_bytes = json.dumps(payload, separators=(',', ':')).encode('utf-8')
    signature = hmac.new(
        secret_key.encode('utf-8'),
        raw_bytes,
        hashlib.sha256,
    ).hexdigest()

    req = urllib.request.Request(
        f"{api_base}/merchant/v1/deposit/init",
        data=raw_bytes,
        headers={
            'Merchant-Gateway-Api-Key': api_key,
            'Signature': signature,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        },
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        data = json.loads(resp.read().decode('utf-8'))

    ext_id = str(data.get('deposit_external_id') or data.get('id') or '')
    checkout_url = str(data.get('url') or data.get('redirect_url') or '')
    return checkout_url, ext_id, es_sandbox


def activar_suscripcion_por_pago(
    transaccion_id: int,
    *,
    referencia_externa: str = '',
    detalle: str = 'Pago confirmado y suscripción activada por 30 días.',
    request=None,
) -> Tuple[TransaccionPago, bool]:
    """
    Activa de forma atómica e idempotente una suscripción por 30 días tras confirmar el pago.
    Retorna `(transaccion, activada_ahora)` donde `activada_ahora=False` si ya había sido procesada.
    """
    ahora = timezone.now()
    with transaction.atomic():
        tx = (
            TransaccionPago.objects
            .select_for_update()
            .select_related('usuario', 'plan')
            .get(pk=transaccion_id)
        )
        if tx.estado == TransaccionPago.ESTADO_APROBADA:
            return tx, False

        owner = obtener_owner_grupo(tx.usuario)

        # Cerrar suscripciones activas previas
        Suscripcion.objects.filter(
            usuario=owner,
            estado=Suscripcion.ESTADO_ACTIVA,
        ).update(
            estado=Suscripcion.ESTADO_CANCELADA,
            fecha_vencimiento=ahora,
        )

        nueva_sub = Suscripcion.objects.create(
            usuario=owner,
            plan=tx.plan,
            estado=Suscripcion.ESTADO_ACTIVA,
            fecha_inicio=ahora,
            fecha_vencimiento=ahora + timedelta(days=30),
        )

        # Ajustar tipo de cuenta y asientos permitidos según el plan contratado
        if tx.plan.asientos > 1:
            if owner.tipo_usuario != Usuario.TIPO_CORPORATIVO:
                owner.tipo_usuario = Usuario.TIPO_CORPORATIVO
                owner.save(update_fields=['tipo_usuario'])
            max_hijos = tx.plan.asientos - 1
            hijos_ids = list(owner.cuentas_hijas.order_by('id').values_list('id', flat=True))
            if len(hijos_ids) > max_hijos:
                excedentes = hijos_ids[max_hijos:]
                Usuario.objects.filter(id__in=excedentes).update(cuenta_padre=None)
        else:
            owner.cuentas_hijas.all().update(cuenta_padre=None)
            if owner.tipo_usuario != Usuario.TIPO_INDIVIDUAL:
                owner.tipo_usuario = Usuario.TIPO_INDIVIDUAL
                owner.save(update_fields=['tipo_usuario'])

        tx.estado = TransaccionPago.ESTADO_APROBADA
        tx.suscripcion_generada = nueva_sub
        tx.fecha_confirmacion = ahora
        if referencia_externa:
            tx.referencia_externa = referencia_externa[:150]
        tx.detalle_estado = detalle[:255]
        tx.save(update_fields=[
            'estado', 'suscripcion_generada', 'fecha_confirmacion',
            'referencia_externa', 'detalle_estado',
        ])

    registrar_evento_seguridad(
        request,
        categoria=AuditLogEventoSeguridad.CATEGORIA_SEGURIDAD,
        accion='PAGO_SUSCRIPCION_APROBADO',
        usuario=owner,
        actor_identificador=owner.username,
        modelo_afectado='TransaccionPago',
        recurso_id=str(tx.uuid),
        exito=True,
        metadata={
            'pasarela': tx.pasarela,
            'plan_codigo': tx.plan.codigo,
            'monto_clp': int(tx.monto_clp),
            'es_modo_prueba': tx.es_modo_prueba,
        },
    )
    return tx, True


class PasarelasPagoInfoView(APIView):
    """
    Expone al frontend qué pasarelas están habilitadas y si el entorno local
    opera en modo simulación de desarrollo (`DEBUG=True` sin llaves reales aún).
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        mp_token = getattr(settings, 'MP_ACCESS_TOKEN', '')
        ap_enabled = bool(getattr(settings, 'ASTROPAY_ENABLED', True))
        ap_key = getattr(settings, 'ASTROPAY_API_KEY', '')
        ap_secret = getattr(settings, 'ASTROPAY_SECRET_KEY', '')
        is_debug = bool(getattr(settings, 'DEBUG', False))

        mp_live_ready = bool(mp_token)
        ap_live_ready = bool(ap_enabled and ap_key and ap_secret)

        return Response({
            "mercadopago": {
                "habilitado": mp_live_ready or is_debug,
                "configurado_api": mp_live_ready,
                "modo_prueba_local": is_debug and not mp_live_ready,
                "nombre": "Mercado Pago Chile",
                "medios": "CuentaRUT, Redcompra Débito, Tarjetas de Crédito y Saldo MP",
            },
            "astropay": {
                "habilitado": ap_enabled and (ap_live_ready or is_debug),
                "configurado_api": ap_live_ready,
                "modo_prueba_local": ap_enabled and is_debug and not ap_live_ready,
                "nombre": "AstroPay",
                "medios": "Billetera AstroPay, tarjetas y pagos locales/internacionales",
            },
        })


class CrearCheckoutPagoView(APIView):
    """
    Inicia una orden de cobro de 30 días para un plan de pago a través de
    Mercado Pago Chile o AstroPay.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        usuario: Any = request.user
        if getattr(usuario, 'cuenta_padre_id', None):
            return Response(
                {"error": "Solo la cuenta titular puede contratar o modificar el plan de suscripción."},
                status=status.HTTP_403_FORBIDDEN,
            )

        plan_codigo = (request.data.get('plan_codigo') or '').strip()
        pasarela = (request.data.get('pasarela') or TransaccionPago.PASARELA_MERCADOPAGO).strip().upper()

        if pasarela not in (TransaccionPago.PASARELA_MERCADOPAGO, TransaccionPago.PASARELA_ASTROPAY):
            return Response(
                {"error": "Pasarela de pago no válida. Selecciona MERCADOPAGO o ASTROPAY."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            plan = Plan.objects.get(codigo=plan_codigo)
        except Plan.DoesNotExist:
            return Response({"error": "El plan solicitado no existe."}, status=status.HTTP_404_NOT_FOUND)

        if float(plan.precio) <= 0:
            return Response(
                {"error": "El Plan Gratis no requiere pasarela de pago."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not plan.esta_disponible_contratacion():
            return Response(
                {
                    "error": (
                        f"El {plan.nombre} no se encuentra abierto para contratación en este momento "
                        "(ventana cerrada o próximamente disponible)."
                    ),
                    "code": "PLAN_NOT_AVAILABLE",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if pasarela == TransaccionPago.PASARELA_ASTROPAY and not getattr(settings, 'ASTROPAY_ENABLED', True):
            return Response(
                {"error": "El pago mediante AstroPay se encuentra temporalmente deshabilitado."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        tx = TransaccionPago.objects.create(
            usuario=usuario,
            plan=plan,
            pasarela=pasarela,
            monto_clp=plan.precio,
            moneda='CLP',
            estado=TransaccionPago.ESTADO_PENDIENTE,
        )

        frontend_base = _obtener_frontend_base_url(request)
        backend_base = _obtener_backend_base_url(request)
        is_debug = bool(getattr(settings, 'DEBUG', False))

        try:
            if pasarela == TransaccionPago.PASARELA_MERCADOPAGO:
                mp_token = getattr(settings, 'MP_ACCESS_TOKEN', '')
                if mp_token:
                    checkout_url, ref_id, es_sandbox = crear_preferencia_mercadopago(
                        tx=tx,
                        owner=usuario,
                        access_token=mp_token,
                        frontend_base=frontend_base,
                        backend_base=backend_base,
                    )
                    tx.checkout_url = checkout_url
                    tx.referencia_externa = ref_id
                    tx.es_modo_prueba = es_sandbox
                    tx.save(update_fields=['checkout_url', 'referencia_externa', 'es_modo_prueba'])
                elif is_debug:
                    sim_url = f"{frontend_base}/panel/planes?simular_tx={tx.uuid}&pasarela=MERCADOPAGO"
                    tx.checkout_url = sim_url
                    tx.es_modo_prueba = True
                    tx.detalle_estado = "Simulación local DEBUG activa (sin MP_ACCESS_TOKEN configurado)."
                    tx.save(update_fields=['checkout_url', 'es_modo_prueba', 'detalle_estado'])
                else:
                    tx.estado = TransaccionPago.ESTADO_RECHAZADA
                    tx.detalle_estado = "Pasarela Mercado Pago pendiente de configurar en producción."
                    tx.save(update_fields=['estado', 'detalle_estado'])
                    return Response(
                        {"error": "Mercado Pago aún no tiene sus credenciales productivas configuradas en el servidor."},
                        status=status.HTTP_503_SERVICE_UNAVAILABLE,
                    )

            elif pasarela == TransaccionPago.PASARELA_ASTROPAY:
                ap_key = getattr(settings, 'ASTROPAY_API_KEY', '')
                ap_secret = getattr(settings, 'ASTROPAY_SECRET_KEY', '')
                ap_env = getattr(settings, 'ASTROPAY_ENV', 'sandbox')
                if ap_key and ap_secret:
                    checkout_url, ref_id, es_sandbox = crear_checkout_astropay(
                        tx=tx,
                        owner=usuario,
                        api_key=ap_key,
                        secret_key=ap_secret,
                        env=ap_env,
                        frontend_base=frontend_base,
                        backend_base=backend_base,
                    )
                    tx.checkout_url = checkout_url
                    tx.referencia_externa = ref_id
                    tx.es_modo_prueba = es_sandbox
                    tx.save(update_fields=['checkout_url', 'referencia_externa', 'es_modo_prueba'])
                elif is_debug:
                    sim_url = f"{frontend_base}/panel/planes?simular_tx={tx.uuid}&pasarela=ASTROPAY"
                    tx.checkout_url = sim_url
                    tx.es_modo_prueba = True
                    tx.detalle_estado = "Simulación local DEBUG activa (sin credenciales ASTROPAY configuradas)."
                    tx.save(update_fields=['checkout_url', 'es_modo_prueba', 'detalle_estado'])
                else:
                    tx.estado = TransaccionPago.ESTADO_RECHAZADA
                    tx.detalle_estado = "Pasarela AstroPay pendiente de configurar en producción."
                    tx.save(update_fields=['estado', 'detalle_estado'])
                    return Response(
                        {"error": "AstroPay aún no tiene sus credenciales productivas configuradas en el servidor."},
                        status=status.HTTP_503_SERVICE_UNAVAILABLE,
                    )

        except urllib.error.HTTPError as exc:
            tx.estado = TransaccionPago.ESTADO_RECHAZADA
            tx.detalle_estado = f"Error HTTP pasarela {pasarela}: {exc.code}"
            tx.save(update_fields=['estado', 'detalle_estado'])
            return Response(
                {"error": f"La pasarela {pasarela} rechazó la inicialización del cobro (HTTP {exc.code})."},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        except Exception as exc:
            tx.estado = TransaccionPago.ESTADO_RECHAZADA
            tx.detalle_estado = f"Fallo conexión pasarela: {str(exc)[:180]}"
            tx.save(update_fields=['estado', 'detalle_estado'])
            return Response(
                {"error": "No fue posible conectar con la pasarela de pago en este momento."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response({
            "uuid": str(tx.uuid),
            "pasarela": tx.pasarela,
            "plan_codigo": plan.codigo,
            "plan_nombre": plan.nombre,
            "monto_clp": int(tx.monto_clp),
            "checkout_url": tx.checkout_url,
            "es_modo_prueba": tx.es_modo_prueba,
            "simulacion_local": bool(is_debug and "simular_tx=" in tx.checkout_url),
        }, status=status.HTTP_201_CREATED)


class EstadoTransaccionPagoView(APIView):
    """Consulta el estado de una transacción propia al retornar desde la pasarela."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, tx_uuid):
        try:
            tx = TransaccionPago.objects.select_related('plan', 'suscripcion_generada').get(
                uuid=tx_uuid,
                usuario=request.user,
            )
        except TransaccionPago.DoesNotExist:
            return Response({"error": "Transacción no encontrada."}, status=status.HTTP_404_NOT_FOUND)

        return Response({
            "uuid": str(tx.uuid),
            "pasarela": tx.pasarela,
            "plan_codigo": tx.plan.codigo,
            "plan_nombre": tx.plan.nombre,
            "monto_clp": int(tx.monto_clp),
            "estado": tx.estado,
            "es_modo_prueba": tx.es_modo_prueba,
            "fecha_creacion": tx.fecha_creacion,
            "fecha_confirmacion": tx.fecha_confirmacion,
            "fecha_vencimiento_suscripcion": (
                tx.suscripcion_generada.fecha_vencimiento if tx.suscripcion_generada else None
            ),
        })


class SimularConfirmacionPagoDevView(APIView):
    """
    Endpoint exclusivo para desarrollo local (`DEBUG=True`) cuando aún no se han
    cargado las llaves de Mercado Pago / AstroPay. Bloqueado con 403 en producción.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if not getattr(settings, 'DEBUG', False):
            return Response(
                {"error": "La simulación de pagos está estrictamente deshabilitada fuera de desarrollo."},
                status=status.HTTP_403_FORBIDDEN,
            )

        tx_uuid = request.data.get('tx_uuid')
        try:
            val_uuid = uuid.UUID(str(tx_uuid))
            tx = TransaccionPago.objects.get(
                uuid=val_uuid,
                usuario=request.user,
                es_modo_prueba=True,
            )
        except (ValueError, TransaccionPago.DoesNotExist):
            return Response({"error": "Orden de prueba no encontrada."}, status=status.HTTP_404_NOT_FOUND)

        tx_actualizada, _ = activar_suscripcion_por_pago(
            tx.pk,
            referencia_externa=f"DEV-SIM-{tx.pasarela}-{str(tx.uuid)[:8]}",
            detalle="Pago simulado en entorno local DEBUG (30 días activados).",
            request=request,
        )
        return Response({
            "message": f"¡Pago de prueba confirmado! Tu {tx_actualizada.plan.nombre} quedó activo por 30 días.",
            "uuid": str(tx_actualizada.uuid),
            "estado": tx_actualizada.estado,
            "plan_codigo": tx_actualizada.plan.codigo,
        })


class MercadoPagoWebhookView(APIView):
    """
    Receptor oficial de Webhooks de Mercado Pago (`POST /api/pagos/webhook/mercadopago/`).
    Valida `x-signature` (HMAC-SHA256) y verifica el pago contra la API de Mercado Pago.
    """
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        topic = (
            request.query_params.get('type')
            or request.query_params.get('topic')
            or request.data.get('type')
            or request.data.get('topic')
            or ''
        )
        data_id = (
            request.query_params.get('data.id')
            or (request.data.get('data') or {}).get('id')
            or request.query_params.get('id')
            or ''
        )
        data_id = str(data_id).strip()

        webhook_secret = getattr(settings, 'MP_WEBHOOK_SECRET', '')
        mp_token = getattr(settings, 'MP_ACCESS_TOKEN', '')
        x_signature = request.META.get('HTTP_X_SIGNATURE', '')
        x_request_id = request.META.get('HTTP_X_REQUEST_ID', '')

        if not webhook_secret:
            return Response(
                {"error": "MP_WEBHOOK_SECRET no configurado."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        if not verificar_firma_webhook_mercadopago(
            x_signature=x_signature,
            x_request_id=x_request_id,
            data_id=data_id,
            webhook_secret=webhook_secret,
        ):
            registrar_evento_seguridad(
                request,
                categoria=AuditLogEventoSeguridad.CATEGORIA_SEGURIDAD,
                accion='WEBHOOK_MP_FIRMA_INVALIDA',
                actor_identificador='mercadopago_webhook',
                modelo_afectado='TransaccionPago',
                recurso_id=data_id[:64],
                exito=False,
            )
            return Response({"error": "Firma x-signature inválida."}, status=status.HTTP_401_UNAUTHORIZED)

        if topic and topic not in ('payment', 'payment.created', 'payment.updated'):
            return Response({"status": "ignored_topic"}, status=status.HTTP_200_OK)

        if not data_id or not mp_token:
            return Response({"error": "Datos insuficientes para verificar el pago."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            mp_payment = consultar_pago_mercadopago(data_id, mp_token)
        except Exception:
            return Response({"error": "No se pudo verificar el pago en Mercado Pago."}, status=status.HTTP_502_BAD_GATEWAY)

        ext_ref = str(mp_payment.get('external_reference') or '').strip()
        mp_status = str(mp_payment.get('status') or '').lower()
        mp_amount = float(mp_payment.get('transaction_amount') or 0)
        mp_currency = str(mp_payment.get('currency_id') or '').upper()

        try:
            tx_uuid = uuid.UUID(ext_ref)
            tx = TransaccionPago.objects.select_related('plan').get(
                uuid=tx_uuid,
                pasarela=TransaccionPago.PASARELA_MERCADOPAGO,
            )
        except (ValueError, TransaccionPago.DoesNotExist):
            return Response({"error": "Referencia de transacción desconocida."}, status=status.HTTP_404_NOT_FOUND)

        if mp_status == 'approved':
            if mp_currency != 'CLP' or mp_amount < float(tx.monto_clp):
                tx.estado = TransaccionPago.ESTADO_RECHAZADA
                tx.detalle_estado = f"Discrepancia de monto/moneda MP ({mp_amount} {mp_currency})."
                tx.save(update_fields=['estado', 'detalle_estado'])
                return Response({"error": "Monto o moneda no coinciden con la orden."}, status=status.HTTP_400_BAD_REQUEST)

            activar_suscripcion_por_pago(
                tx.pk,
                referencia_externa=str(mp_payment.get('id') or data_id),
                detalle="Pago aprobado en Mercado Pago Chile (30 días activados).",
                request=request,
            )
        elif mp_status in ('rejected', 'cancelled'):
            if tx.estado == TransaccionPago.ESTADO_PENDIENTE:
                tx.estado = TransaccionPago.ESTADO_RECHAZADA
                tx.referencia_externa = str(mp_payment.get('id') or data_id)[:150]
                tx.detalle_estado = f"Pago {mp_status} en Mercado Pago."
                tx.save(update_fields=['estado', 'referencia_externa', 'detalle_estado'])

        return Response({"status": "processed"}, status=status.HTTP_200_OK)


class AstroPayWebhookView(APIView):
    """
    Receptor oficial de callbacks de AstroPay (`POST /api/pagos/webhook/astropay/`).
    Verifica firma HMAC-SHA256 en el header `Signature`.
    """
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        secret_key = getattr(settings, 'ASTROPAY_SECRET_KEY', '')
        if not secret_key:
            return Response(
                {"error": "ASTROPAY_SECRET_KEY no configurada."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        raw_body: bytes = request.body or b''
        signature_header = request.META.get('HTTP_SIGNATURE', '')

        if not verificar_firma_webhook_astropay(
            raw_body=raw_body,
            signature_header=signature_header,
            secret_key=secret_key,
        ):
            registrar_evento_seguridad(
                request,
                categoria=AuditLogEventoSeguridad.CATEGORIA_SEGURIDAD,
                accion='WEBHOOK_ASTROPAY_FIRMA_INVALIDA',
                actor_identificador='astropay_webhook',
                modelo_afectado='TransaccionPago',
                exito=False,
            )
            return Response({"error": "Firma Signature inválida."}, status=status.HTTP_401_UNAUTHORIZED)

        try:
            payload = json.loads(raw_body.decode('utf-8')) if raw_body else {}
        except ValueError:
            return Response({"error": "JSON inválido."}, status=status.HTTP_400_BAD_REQUEST)

        merchant_deposit_id = str(payload.get('merchant_deposit_id') or '').strip()
        ap_status = str(payload.get('status') or '').upper()
        deposit_ext_id = str(payload.get('deposit_external_id') or '')
        ap_amount = payload.get('amount')
        ap_currency = str(payload.get('currency') or 'CLP').upper()

        try:
            tx_uuid = uuid.UUID(merchant_deposit_id)
            tx = TransaccionPago.objects.select_related('plan').get(
                uuid=tx_uuid,
                pasarela=TransaccionPago.PASARELA_ASTROPAY,
            )
        except (ValueError, TransaccionPago.DoesNotExist):
            return Response({"error": "Transacción AstroPay no encontrada."}, status=status.HTTP_404_NOT_FOUND)

        if ap_status == 'APPROVED':
            if ap_currency != 'CLP' or (ap_amount is not None and float(ap_amount) < float(tx.monto_clp)):
                tx.estado = TransaccionPago.ESTADO_RECHAZADA
                tx.detalle_estado = f"Discrepancia de monto/moneda AstroPay ({ap_amount} {ap_currency})."
                tx.save(update_fields=['estado', 'detalle_estado'])
                return Response({"error": "Monto o moneda no coinciden."}, status=status.HTTP_400_BAD_REQUEST)

            activar_suscripcion_por_pago(
                tx.pk,
                referencia_externa=deposit_ext_id,
                detalle="Pago aprobado en AstroPay (30 días activados).",
                request=request,
            )
        elif ap_status in ('CANCELLED', 'REJECTED', 'EXPIRED'):
            if tx.estado == TransaccionPago.ESTADO_PENDIENTE:
                tx.estado = (
                    TransaccionPago.ESTADO_EXPIRADA
                    if ap_status == 'EXPIRED'
                    else TransaccionPago.ESTADO_RECHAZADA
                )
                if deposit_ext_id:
                    tx.referencia_externa = deposit_ext_id[:150]
                tx.detalle_estado = f"Transacción {ap_status} en AstroPay."
                tx.save(update_fields=['estado', 'referencia_externa', 'detalle_estado'])

        return Response({"status": "processed"}, status=status.HTTP_200_OK)
