'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { getApiUrl } from '../../../../utils/api';
import { formatearRutChileno, validarRutChileno } from '../../../../utils/rut';

type FormState = 'idle' | 'submitting' | 'success' | 'error';

export default function ReportarRiesgoPage() {
  const { uid } = useParams<{ uid: string }>();
  const [empresaIdParam, setEmpresaIdParam] = useState<number | null>(null);
  const [esDemoFundador, setEsDemoFundador] = useState(false);

  const [form, setForm] = useState({
    descripcion: '',
    lugar: '',
    nombre_reportante: '',
    rut_reportante: '',
    contacto_reportante: '',
  });

  const [aceptaPrivacidad, setAceptaPrivacidad] = useState(false);
  const [formState, setFormState] = useState<FormState>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const tieneDatosOpcionales = Boolean(
    form.nombre_reportante.trim() ||
    form.rut_reportante.trim() ||
    form.contacto_reportante.trim()
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm(prev => ({
      ...prev,
      [name]: name === 'rut_reportante' ? formatearRutChileno(value) : value,
    }));
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !uid) return;
    const empStr = new URLSearchParams(window.location.search).get('empresa');
    if (!empStr) return;
    const parsed = Number(empStr);
    if (!Number.isNaN(parsed) && parsed > 0) {
      setEmpresaIdParam(parsed);
      fetch(getApiUrl(`/api/publico/${uid}/empresas/?empresa=${parsed}`))
        .then((r) => (r.ok ? r.json() : []))
        .then((arr) => {
          if (Array.isArray(arr) && arr[0]?.es_demo_fundador) {
            setEsDemoFundador(true);
          }
        })
        .catch(() => {});
    }
  }, [uid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.descripcion.trim() || !form.lugar.trim()) return;

    let rutLimpioFormateado: string | null = null;
    if (form.rut_reportante.trim()) {
      const checkRut = validarRutChileno(form.rut_reportante);
      if (!checkRut.valido) {
        setErrorMsg(checkRut.error || 'El RUT opcional ingresado no es válido.');
        setFormState('error');
        return;
      }
      rutLimpioFormateado = checkRut.formateado;
    }

    if (tieneDatosOpcionales && !aceptaPrivacidad) {
      setErrorMsg('Debes autorizar expresamente el tratamiento de tus datos identificatorios opcionales o dejarlos en blanco para reportar de forma anónima.');
      setFormState('error');
      return;
    }

    setFormState('submitting');
    setErrorMsg('');

    try {
      const res = await fetch(getApiUrl(`/api/publico/${uid}/reportar-riesgo/`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(empresaIdParam ? { empresa: empresaIdParam } : {}),
          descripcion: form.descripcion,
          lugar: form.lugar,
          nombre_reportante: form.nombre_reportante || null,
          rut_reportante: rutLimpioFormateado,
          contacto_reportante: form.contacto_reportante || null,
          acepta_privacidad: tieneDatosOpcionales ? aceptaPrivacidad : false,
        }),
      });

      if (res.ok) {
        setFormState('success');
      } else {
        const data = await res.json();
        const msgConsent = Array.isArray(data.acepta_privacidad) ? data.acepta_privacidad[0] : data.acepta_privacidad;
        setErrorMsg(msgConsent || data.error || 'Ocurrió un error al enviar el reporte.');
        setFormState('error');
      }
    } catch {
      setErrorMsg('No se pudo conectar al servidor. Verifica tu conexión a Internet.');
      setFormState('error');
    }
  };

  if (formState === 'success') {
    return (
      <div style={styles.pageWrapper}>
        <div style={styles.successCard}>
          <div style={styles.successIcon}>✅</div>
          <h1 style={styles.successTitle}>¡Reporte enviado!</h1>
          <p style={styles.successText}>
            Gracias por reportar esta condición insegura. El prevencionista de
            tu empresa lo revisará y tomará las medidas necesarias a la brevedad.
          </p>
          <p style={styles.successSub}>Puedes cerrar esta ventana.</p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.pageWrapper}>
      <div style={styles.card}>
        {/* Header */}
        <div style={styles.header}>
          <div style={styles.badge}>🦺 Portal de Participación</div>
          {esDemoFundador && (
            <div style={{ marginTop: '8px', padding: '6px 12px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.16)', border: '1px solid rgba(245, 158, 11, 0.4)', color: '#fde68a', fontSize: '11px', fontWeight: 700 }}>
              🧪 Entorno Demo Fundador (Canal en Modo de Evaluación)
            </div>
          )}
          <h1 style={styles.title}>Reportar Condición Insegura</h1>
          <p style={styles.subtitle}>
            Usa este formulario para informar sobre un peligro, condición o
            acto inseguro en tu lugar de trabajo. No necesitas cuenta ni
            contraseña.
          </p>
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          {/* Descripción */}
          <div style={styles.fieldGroup}>
            <label style={styles.label} htmlFor="descripcion">
              ¿Qué detectaste? <span style={styles.required}>*</span>
            </label>
            <textarea
              id="descripcion"
              name="descripcion"
              value={form.descripcion}
              onChange={handleChange}
              required
              rows={4}
              placeholder="Ej: Cable eléctrico pelado en el pasillo de bodega, baranda floja en escalera..."
              style={styles.textarea}
            />
          </div>

          {/* Lugar */}
          <div style={styles.fieldGroup}>
            <label style={styles.label} htmlFor="lugar">
              ¿Dónde está la situación? <span style={styles.required}>*</span>
            </label>
            <input
              id="lugar"
              name="lugar"
              value={form.lugar}
              onChange={handleChange}
              required
              type="text"
              placeholder="Ej: Bodega principal, Piso 2 – oficina 204, Patio de carga..."
              style={styles.input}
            />
          </div>

          <div style={styles.divider}>
            <span style={styles.dividerText}>Tus datos (opcionales)</span>
          </div>
          <p style={styles.optionalNote}>
            Si quieres que el prevencionista pueda contactarte con el
            resultado, ingresa tus datos. Puedes dejarlos en blanco.
          </p>

          {/* Nombre */}
          <div style={styles.fieldGroup}>
            <label style={styles.label} htmlFor="nombre_reportante">
              Tu nombre completo
            </label>
            <input
              id="nombre_reportante"
              name="nombre_reportante"
              value={form.nombre_reportante}
              onChange={handleChange}
              type="text"
              placeholder="Nombre completo (opcional)"
              style={styles.input}
            />
          </div>

          {/* RUT */}
          <div style={styles.twoCol}>
            <div style={styles.fieldGroup}>
              <label style={styles.label} htmlFor="rut_reportante">
                RUT
              </label>
              <input
                id="rut_reportante"
                name="rut_reportante"
                value={form.rut_reportante}
                onChange={handleChange}
                type="text"
                placeholder="12.345.678-9"
                style={styles.input}
              />
            </div>
            <div style={styles.fieldGroup}>
              <label style={styles.label} htmlFor="contacto_reportante">
                Email o teléfono
              </label>
              <input
                id="contacto_reportante"
                name="contacto_reportante"
                value={form.contacto_reportante}
                onChange={handleChange}
                type="text"
                placeholder="email@ejemplo.com"
                style={styles.input}
              />
            </div>
          </div>

          {tieneDatosOpcionales && (
            <label
              htmlFor="acepta_privacidad"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                cursor: 'pointer',
                fontSize: '12px',
                color: '#e2e8f0',
                background: 'rgba(245, 158, 11, 0.08)',
                padding: '12px 14px',
                borderRadius: '10px',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                lineHeight: 1.5,
              }}
            >
              <input
                id="acepta_privacidad"
                type="checkbox"
                checked={aceptaPrivacidad}
                onChange={(e) => setAceptaPrivacidad(e.target.checked)}
                required={tieneDatosOpcionales}
                style={{ marginTop: '3px', width: '16px', height: '16px', flexShrink: 0, accentColor: '#f59e0b' }}
              />
              <span>
                Autorizo el tratamiento voluntario de mis datos identificatorios opcionales (nombre, RUT o contacto) por el prevencionista de mi empresa y HD Prevención (Encargado) para dar seguimiento a este reporte, conforme a la{' '}
                <a href="/privacidad" target="_blank" style={{ color: '#fb923c', textDecoration: 'underline', fontWeight: 600 }}>
                  Política de Privacidad
                </a>. <span style={styles.required}>*</span>
              </span>
            </label>
          )}

          {formState === 'error' && (
            <div style={styles.errorBox}>⚠️ {errorMsg}</div>
          )}

          <div style={{ fontSize: '11px', color: '#94a3b8', background: 'rgba(15, 23, 42, 0.6)', padding: '10px 14px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)', lineHeight: 1.5 }}>
            🔒 <strong>Aviso de Privacidad (Art. 14 ter Ley N° 21.719):</strong> Los datos entregados se utilizan únicamente para evaluar y corregir la condición de riesgo en faena (Responsable: tu empresa empleadora; Encargado tecnológico: HD Prevención). Conoce tus derechos ARCO-POL en{' '}
            <a href="/derechos-arco" target="_blank" style={{ color: '#fb923c', textDecoration: 'underline' }}>
              /derechos-arco
            </a>{' '}y nuestra{' '}
            <a href="/privacidad" target="_blank" style={{ color: '#fb923c', textDecoration: 'underline' }}>
              Política de Privacidad
            </a>.
          </div>

          <button
            type="submit"
            disabled={
              formState === 'submitting' ||
              !form.descripcion.trim() ||
              !form.lugar.trim()
            }
            style={{
              ...styles.submitBtn,
              opacity: formState === 'submitting' ? 0.7 : 1,
              cursor: formState === 'submitting' ? 'not-allowed' : 'pointer',
            }}
          >
            {formState === 'submitting' ? 'Enviando...' : '📤 Enviar Reporte'}
          </button>
        </form>

        <p style={styles.footer}>
          Este portal es gestionado por el prevencionista de riesgos de tu empresa.
        </p>
      </div>
    </div>
  );
}

/* ───────────── Estilos ───────────── */
const styles: Record<string, React.CSSProperties> = {
  pageWrapper: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px 16px',
    fontFamily: "'Inter', 'Segoe UI', sans-serif",
  },
  card: {
    background: 'rgba(30, 41, 59, 0.9)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '20px',
    maxWidth: '560px',
    width: '100%',
    padding: '40px 36px',
    boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
  },
  header: {
    textAlign: 'center',
    marginBottom: '32px',
  },
  badge: {
    display: 'inline-block',
    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
    color: '#1a1a1a',
    fontSize: '12px',
    fontWeight: 700,
    letterSpacing: '0.05em',
    textTransform: 'uppercase',
    padding: '5px 14px',
    borderRadius: '20px',
    marginBottom: '14px',
  },
  title: {
    fontSize: '26px',
    fontWeight: 800,
    color: '#f1f5f9',
    margin: '0 0 10px',
    lineHeight: 1.2,
  },
  subtitle: {
    fontSize: '14px',
    color: '#94a3b8',
    lineHeight: 1.6,
    margin: 0,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  label: {
    fontSize: '13px',
    fontWeight: 600,
    color: '#cbd5e1',
    letterSpacing: '0.02em',
  },
  required: {
    color: '#f87171',
  },
  input: {
    background: 'rgba(15, 23, 42, 0.7)',
    border: '1px solid rgba(148, 163, 184, 0.2)',
    borderRadius: '10px',
    padding: '11px 14px',
    fontSize: '14px',
    color: '#f1f5f9',
    outline: 'none',
    transition: 'border-color 0.2s',
    width: '100%',
    boxSizing: 'border-box',
  },
  textarea: {
    background: 'rgba(15, 23, 42, 0.7)',
    border: '1px solid rgba(148, 163, 184, 0.2)',
    borderRadius: '10px',
    padding: '11px 14px',
    fontSize: '14px',
    color: '#f1f5f9',
    outline: 'none',
    resize: 'vertical',
    fontFamily: 'inherit',
    lineHeight: 1.6,
    width: '100%',
    boxSizing: 'border-box',
  },
  divider: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    margin: '4px 0 0',
  },
  dividerText: {
    fontSize: '12px',
    fontWeight: 600,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    whiteSpace: 'nowrap',
  },
  optionalNote: {
    fontSize: '12px',
    color: '#64748b',
    margin: '-10px 0 0',
    lineHeight: 1.5,
  },
  twoCol: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '14px',
  },
  errorBox: {
    background: 'rgba(239, 68, 68, 0.15)',
    border: '1px solid rgba(239, 68, 68, 0.4)',
    borderRadius: '10px',
    padding: '12px 16px',
    fontSize: '13px',
    color: '#fca5a5',
  },
  submitBtn: {
    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
    color: '#1a1a1a',
    fontWeight: 800,
    fontSize: '15px',
    border: 'none',
    borderRadius: '12px',
    padding: '14px',
    marginTop: '4px',
    transition: 'transform 0.15s, box-shadow 0.15s',
    boxShadow: '0 4px 20px rgba(245, 158, 11, 0.35)',
  },
  footer: {
    textAlign: 'center',
    fontSize: '11px',
    color: '#475569',
    marginTop: '24px',
    marginBottom: 0,
  },
  successCard: {
    background: 'rgba(30, 41, 59, 0.9)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(16, 185, 129, 0.3)',
    borderRadius: '20px',
    maxWidth: '440px',
    width: '100%',
    padding: '52px 40px',
    textAlign: 'center',
    boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
  },
  successIcon: {
    fontSize: '52px',
    marginBottom: '16px',
  },
  successTitle: {
    fontSize: '26px',
    fontWeight: 800,
    color: '#10b981',
    margin: '0 0 12px',
  },
  successText: {
    fontSize: '15px',
    color: '#94a3b8',
    lineHeight: 1.65,
    margin: '0 0 16px',
  },
  successSub: {
    fontSize: '13px',
    color: '#475569',
    margin: 0,
  },
};
