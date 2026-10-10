import { useState, type FormEvent } from 'react';
import { supabase, type ConsultationBookingInput } from '../lib/supabase';

type Status = 'idle' | 'submitting' | 'success' | 'error';

interface ErrorInfo {
  message: string;
  type: 'validation' | 'duplicate' | 'rate_limit' | 'blacklist' | 'unknown';
}

interface SuccessResult {
  trackingId: string;
  trackingUrl: string;
}

const COUNTRIES = ['Colombia', 'Venezuela'] as const;

const TEXTAREA_MAX = 2000;

const FIELDS: Array<{
  key: keyof ConsultationBookingInput;
  label: string;
  type: 'text' | 'email' | 'tel' | 'textarea' | 'select' | 'message';
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  options?: readonly string[];
  help?: string;
}> = [
  { key: 'name', label: 'Nombre', type: 'text', placeholder: 'Tu nombre completo', required: true, maxLength: 255 },
  { key: 'email', label: 'Email', type: 'email', placeholder: 'tu@email.com', required: true, maxLength: 255 },
  { key: 'phone', label: 'Telefono / WhatsApp', type: 'tel', placeholder: '+57 300 0000000', maxLength: 30 },
  { key: 'country', label: 'Pais', type: 'select', required: true, options: COUNTRIES, placeholder: 'Selecciona tu pais' },
  { key: 'company_name', label: 'Nombre de la empresa', type: 'text', placeholder: 'Mi Negocio S.A.S.', maxLength: 255 },
  { key: 'employee_count', label: 'Cuantos empleados tiene la empresa?', type: 'textarea', placeholder: 'Ej: 1-5, 6-20, 21-50, 51-200, 200+', maxLength: 100 },
  { key: 'automation_type', label: 'Que tipo de automatizacion necesitas?', type: 'textarea', placeholder: 'Ej: Bot para Instagram, conectar mi CRM con WhatsApp, automatizar cotizaciones, flujos con n8n, respuesta automatica de emails...', maxLength: TEXTAREA_MAX, help: 'Describe tu idea con el detalle que quieras.' },
  { key: 'social_media', label: 'Donde atiendes a tus clientes?', type: 'textarea', placeholder: 'Ej: Instagram, WhatsApp, Facebook, web, email, todas...', maxLength: 300 },
  { key: 'current_automation', label: 'Ya tienes algo automatizado?', type: 'textarea', placeholder: 'Ej: Tengo un bot pero no agenda, uso ManyChat para Instagram, no tengo nada aun...', maxLength: 500 },
  { key: 'referral_source', label: 'Como nos conociste?', type: 'textarea', placeholder: 'Ej: Un amigo me recomendo, vi un reel, encontre por Google buscando bots para WhatsApp...', maxLength: 300 },
  { key: 'urgency', label: 'Cuando quieres empezar?', type: 'textarea', placeholder: 'Ej: Lo necesito ya, en las proximas 2 semanas, estoy explorando opciones...', maxLength: 300 },
  { key: 'message', label: 'Algo mas que quieras contarnos?', type: 'message', placeholder: 'Cualquier detalle extra que consideres importante...', maxLength: TEXTAREA_MAX, help: 'Opcional. Si ya lo cubriste arriba, puedes dejarlo vacio.' },
];

export default function ConsultationForm() {
  const [form, setForm] = useState<ConsultationBookingInput>({
    name: '',
    email: '',
    phone: '',
    country: '',
    company_name: '',
    employee_count: '',
    automation_type: '',
    social_media: '',
    current_automation: '',
    referral_source: '',
    urgency: '',
    message: '',
  });
  const [status, setStatus] = useState<Status>('idle');
  const [errorInfo, setErrorInfo] = useState<ErrorInfo | null>(null);
  const [success, setSuccess] = useState<SuccessResult | null>(null);
  const [copied, setCopied] = useState(false);

  function update<K extends keyof ConsultationBookingInput>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function validate(): string | null {
    if (!form.name.trim()) return 'El nombre es obligatorio';
    if (form.name.length > 255) return 'El nombre es demasiado largo';
    if (!form.email.trim()) return 'El email es obligatorio';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return 'El email no es valido';
    if (form.phone && form.phone.length > 30) return 'El telefono es demasiado largo';
    if (!form.country) return 'Selecciona tu pais';
    if (form.country !== 'Colombia' && form.country !== 'Venezuela') return 'Solo atendemos Colombia y Venezuela';
    for (const f of FIELDS) {
      if (f.maxLength && form[f.key] && (form[f.key] as string).length > f.maxLength) {
        return `El campo "${f.label}" excede el maximo de ${f.maxLength} caracteres`;
      }
    }
    return null;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setStatus('error');
      setErrorInfo({ message: validationError, type: 'validation' });
      return;
    }

    setStatus('submitting');
    setErrorInfo(null);

    try {
      const { data, error } = await supabase.rpc('create_consultation', {
        p_name: form.name.trim(),
        p_email: form.email.trim(),
        p_country: form.country || null,
        p_phone: form.phone?.trim() || null,
        p_company_name: form.company_name?.trim() || null,
        p_employee_count: form.employee_count?.trim() || null,
        p_automation_type: form.automation_type?.trim() || null,
        p_social_media: form.social_media?.trim() || null,
        p_current_automation: form.current_automation?.trim() || null,
        p_referral_source: form.referral_source?.trim() || null,
        p_urgency: form.urgency?.trim() || null,
        p_message: form.message?.trim() || null,
      });

      if (error) {
        // Clasificar tipos de error para mostrar un mensaje contextualizado.
        // Codigos plpgsql que devolvemos desde la RPC:
        //   'P0001' = duplicado por email en 30 minutos
        //   'P0002' = rate limit (3/IP/24h)
        //   'P0003' = blacklist dominio email
        //   '23502' = campo obligatorio vacio
        //   '23505' = email invalido
        //   '22001' = campo demasiado largo
        const code = (error as any).code as string | undefined;
        const rawMsg = error.message || '';

        let type: ErrorInfo['type'] = 'unknown';
        if (code === 'P0001') type = 'duplicate';
        else if (code === 'P0002') type = 'rate_limit';
        else if (code === 'P0003') type = 'blacklist';
        else if (code === '23502' || code === '23505' || code === '22001') type = 'validation';

        throw Object.assign(new Error(rawMsg), { type, code });
      }

      if (!data || !Array.isArray(data) || data.length === 0 || !data[0].tracking_id) {
        throw Object.assign(new Error('No se recibio el tracking_id'), { type: 'unknown' as const });
      }

      const trackingId = data[0].tracking_id as string;
      const rawBase = import.meta.env.BASE_URL || '/';
      const base = rawBase.endsWith('/') ? rawBase : rawBase + '/';
      const trackingUrl = `${window.location.origin}${base}formulario-consulta/seguimiento?tracking_id=${trackingId}`;

      setSuccess({ trackingId, trackingUrl });
      setStatus('success');
    } catch (err) {
      setStatus('error');
      const e = err as Error & { type?: ErrorInfo['type']; code?: string };
      const type = e.type ?? 'unknown';
      const msg = e.message || 'Error desconocido al enviar la solicitud';
      setErrorInfo({ message: msg, type });
      // Scroll al top para que el usuario vea el error
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }

  async function copyLink() {
    if (!success) return;
    try {
      await navigator.clipboard.writeText(success.trackingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  if (status === 'success' && success) {
    return <SuccessView result={success} onCopy={copyLink} copied={copied} onReset={() => { setSuccess(null); setStatus('idle'); setForm({ name: '', email: '', phone: '', country: '', company_name: '', employee_count: '', automation_type: '', social_media: '', current_automation: '', referral_source: '', urgency: '', message: '' }); }} />;
  }

  return (
    <form onSubmit={handleSubmit} className="consultation-form" noValidate>
      <div className="consultation-intro">
        <span className="consultation-tag">
          <i className="bi bi-lightning-charge-fill"></i> Consulta gratuita
        </span>
        <h1 className="consultation-title">Agenda tu consulta gratuita</h1>
        <p className="consultation-subtitle">
          analizamos tu negocio y te proponemos la automatizacion ideal. Sin costo, sin compromiso.
        </p>
      </div>

      {status === 'error' && errorInfo && (
        <div className={`consultation-alert consultation-alert-${errorInfo.type}`} role="alert">
          <span className="consultation-alert-icon">
            {errorInfo.type === 'duplicate' && <i className="bi bi-clock-history"></i>}
            {errorInfo.type === 'rate_limit' && <i className="bi bi-shield-exclamation"></i>}
            {errorInfo.type === 'blacklist' && <i className="bi bi-slash-circle"></i>}
            {errorInfo.type === 'validation' && <i className="bi bi-exclamation-triangle-fill"></i>}
            {errorInfo.type === 'unknown' && <i className="bi bi-bug-fill"></i>}
          </span>
          <div className="consultation-alert-body">
            <div className="consultation-alert-title">
              {errorInfo.type === 'duplicate' && 'Solicitud duplicada'}
              {errorInfo.type === 'rate_limit' && 'Limite diario alcanzado'}
              {errorInfo.type === 'blacklist' && 'Email no permitido'}
              {errorInfo.type === 'validation' && 'Revisa el formulario'}
              {errorInfo.type === 'unknown' && 'Ocurrio un error'}
            </div>
            <div className="consultation-alert-msg">{errorInfo.message}</div>
            {(errorInfo.type === 'rate_limit' || errorInfo.type === 'duplicate') && (
              <div className="consultation-alert-hint">
                <i className="bi bi-info-circle"></i>
                {' '}
                {errorInfo.type === 'rate_limit'
                  ? 'Espera 24 horas o contactanos directamente por WhatsApp.'
                  : 'Si necesitas corregir algo, espera 30 minutos o agendanos via el enlace de seguimiento que ya recibiste.'}
              </div>
            )}
            {errorInfo.type === 'blacklist' && (
              <a
                href="https://wa.me/573243489277"
                target="_blank"
                rel="noopener noreferrer"
                className="consultation-alert-cta"
                onClick={(e) => e.stopPropagation()}
              >
                <i className="bi bi-whatsapp"></i> Escribenos por WhatsApp
              </a>
            )}
          </div>
        </div>
      )}

      <div className="consultation-cards">
        {FIELDS.map((field, idx) => (
          <FieldCard key={field.key} field={field} index={idx + 1} value={form[field.key] ?? ''} onChange={(v) => update(field.key, v)} />
        ))}
      </div>

      <button type="submit" className="btn btn-primary btn-lg consultation-submit" disabled={status === 'submitting'}>
        {status === 'submitting' ? (
          <>
            <span className="loading-spinner"></span> Enviando...
          </>
        ) : (
          <>
            Enviar solicitud <i className="bi bi-arrow-right"></i>
          </>
        )}
      </button>

      <p className="consultation-footer-note">
        <i className="bi bi-shield-check"></i> Solo atendemos Colombia y Venezuela. Tus datos se usan unicamente para contactarte.
      </p>
    </form>
  );
}

function FieldCard({
  field,
  index,
  value,
  onChange,
}: {
  field: typeof FIELDS[number];
  index: number;
  value: string;
  onChange: (v: string) => void;
}) {
  const fieldId = `field-${field.key}`;
  const isRequired = field.required;
  return (
    <div className="consultation-card">
      <div className="consultation-card-header">
        <span className="consultation-card-num">{String(index).padStart(2, '0')}</span>
        <label className="form-label" htmlFor={fieldId}>
          {field.label}
          {isRequired ? <span style={{ color: 'var(--color-accent-2)' }}> *</span> : <span className="consultation-optional"> (opcional)</span>}
        </label>
      </div>

      {field.type === 'text' || field.type === 'email' || field.type === 'tel' ? (
        <input
          className="form-input consultation-input"
          id={fieldId}
          name={field.key}
          type={field.type}
          placeholder={field.placeholder}
          required={isRequired}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={field.maxLength}
          autoComplete={
            field.key === 'name'
              ? 'name'
              : field.type === 'email'
                ? 'email'
                : field.type === 'tel'
                  ? 'tel'
                  : undefined
          }
        />
      ) : field.type === 'select' ? (
        <select
          className="form-input consultation-input"
          id={fieldId}
          name={field.key}
          required={isRequired}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="country"
        >
          <option value="">{field.placeholder ?? 'Selecciona...'}</option>
          {(field.options ?? []).map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      ) : (
        <textarea
          className="form-textarea consultation-input"
          id={fieldId}
          name={field.key}
          placeholder={field.placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={field.maxLength}
          rows={field.type === 'message' ? 5 : 3}
        />
      )}

      {field.help && <p className="consultation-card-help">{field.help}</p>}
      {field.maxLength && value.length > 0 && (
        <p className="consultation-card-counter">{value.length}/{field.maxLength}</p>
      )}
    </div>
  );
}

function SuccessView({
  result,
  onCopy,
  copied,
  onReset,
}: {
  result: SuccessResult;
  onCopy: () => void;
  copied: boolean;
  onReset: () => void;
}) {
  const qrCanvasId = 'consultation-qr-canvas';

  function downloadQr() {
    const canvas = document.getElementById(qrCanvasId) as HTMLCanvasElement | null;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `hookbloq-consulta-${result.trackingId.slice(0, 8)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  return (
    <div className="consultation-success">
      <div className="consultation-success-head">
        <span className="consultation-success-check">
          <i className="bi bi-check-lg"></i>
        </span>
        <h2 className="consultation-success-title">Solicitud enviada!</h2>
        <p className="consultation-success-text">
          Recibimos tu solicitud de consulta gratuita. Para revisar el estado en cualquier momento, guarda este enlace:
        </p>
      </div>

      <div className="consultation-tracking-card">
        <div className="consultation-tracking-left">
          <div className="form-label">Tu enlace de seguimiento</div>
          <div className="consultation-tracking-url">{result.trackingUrl}</div>

          <div className="consultation-tracking-actions">
            <a href={result.trackingUrl} className="btn btn-primary btn-md">
              <i className="bi bi-eye"></i> Ver estado
            </a>
            <button type="button" className="btn btn-outline btn-md" onClick={onCopy}>
              <i className="bi bi-clipboard"></i> {copied ? 'Copiado!' : 'Copiar enlace'}
            </button>
            <button type="button" className="btn btn-outline btn-md" onClick={downloadQr}>
              <i className="bi bi-download"></i> Descargar QR
            </button>
          </div>

          <div className="consultation-tracking-hint">
            <i className="bi bi-info-circle"></i> Tambien puedes escanear el codigo QR con tu celular para abrir el enlace directamente.
          </div>
        </div>

        <div className="consultation-tracking-qr">
          <QrCanvas id={qrCanvasId} value={result.trackingUrl} />
        </div>
      </div>

      <div className="consultation-success-what">
        <h3 className="font-display font-extrabold mb-3">Que pasa ahora?</h3>
        <ol className="consultation-steps">
          <li>
            <span className="consultation-step-num">1</span>
            <div>
              <div className="font-bold">Revisamos tu solicitud</div>
              <div className="text-sm text-ink-muted"> Leemos tu caso y lo analizamos.</div>
            </div>
          </li>
          <li>
            <span className="consultation-step-num">2</span>
            <div>
              <div className="font-bold">Te contactamos</div>
              <div className="text-sm text-ink-muted"> Por WhatsApp o email, segun lo que nos indicaste.</div>
            </div>
          </li>
          <li>
            <span className="consultation-step-num">3</span>
            <div>
              <div className="font-bold">Hablamos de tu automatizacion</div>
              <div className="text-sm text-ink-muted"> Llamada o chat para diseno la solucion.</div>
            </div>
          </li>
        </ol>
      </div>

      <button type="button" className="btn btn-ghost" onClick={onReset}>
        <i className="bi bi-arrow-left"></i> Enviar otra solicitud
      </button>
    </div>
  );
}

import QRCode from 'qrcode';

function QrCanvas({ id, value }: { id: string; value: string }) {
  const ref = (canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    QRCode.toCanvas(canvas, value, {
      width: 200,
      margin: 2,
      color: {
        dark: '#0a0a0a',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'H',
    }).catch((err) => console.error('[qr] Error generando QR:', err));
  };

  return (
    <div className="consultation-qr-wrap">
      <canvas id={id} ref={ref} width={200} height={200} aria-label="Codigo QR de seguimiento" role="img"></canvas>
      <span className="consultation-qr-caption">Escanea para ver el estado</span>
    </div>
  );
}