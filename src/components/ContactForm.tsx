import { useState, type FormEvent } from 'react';
import { supabase, type ContactMessageInput } from '../lib/supabase';

type Status = 'idle' | 'submitting' | 'success' | 'error';

type ErrorType = 'validation' | 'duplicate' | 'rate_limit' | 'blacklist' | 'unknown';

interface ErrorInfo {
  message: string;
  type: ErrorType;
}

export default function ContactForm() {
  const [form, setForm] = useState<ContactMessageInput>({
    name: '',
    email: '',
    phone: '',
    country: '',
    message: '',
  });
  const [status, setStatus] = useState<Status>('idle');
  const [errorInfo, setErrorInfo] = useState<ErrorInfo | null>(null);

  function update<K extends keyof ContactMessageInput>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function validate(): string | null {
    if (!form.name.trim()) return 'El nombre es obligatorio';
    if (form.name.length > 255) return 'El nombre es demasiado largo';
    if (!form.email.trim()) return 'El email es obligatorio';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return 'El email no es valido';
    if (form.phone && form.phone.length > 30) return 'El telefono es demasiado largo';
    if (form.country && form.country.length > 50) return 'El pais es demasiado largo';
    if (!form.message.trim()) return 'El mensaje es obligatorio';
    if (form.message.length > 2000) return 'El mensaje es demasiado largo (max 2000 caracteres)';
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
      const { error } = await supabase.rpc('create_contact_message', {
        p_name: form.name.trim(),
        p_email: form.email.trim(),
        p_country: form.country?.trim() || null,
        p_phone: form.phone?.trim() || null,
        p_message: form.message.trim(),
      });

      if (error) {
        const code = (error as any).code as string | undefined;
        const rawMsg = error.message || '';
        let type: ErrorType = 'unknown';
        if (code === 'P0001') type = 'duplicate';
        else if (code === 'P0002') type = 'rate_limit';
        else if (code === 'P0003') type = 'blacklist';
        else if (code === '23502' || code === '23505' || code === '22001') type = 'validation';
        throw Object.assign(new Error(rawMsg), { type, code });
      }

      setStatus('success');
      setForm({ name: '', email: '', phone: '', country: '', message: '' });
      setTimeout(() => setStatus('idle'), 6000);
    } catch (err) {
      setStatus('error');
      const e = err as Error & { type?: ErrorType; code?: string };
      const type = e.type ?? 'unknown';
      const msg = e.message || 'Error desconocido al enviar el mensaje';
      setErrorInfo({ message: msg, type });
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="card bg-elevated"
      style={{ borderColor: 'var(--color-accent-ink)' }}
    >
      <h3 className="font-display text-xl font-extrabold mb-4">Envia tu mensaje</h3>

      {status === 'success' && (
        <div className="alert alert-success mb-4" role="status">
          Mensaje enviado con exito. Te contactaremos pronto.
        </div>
      )}

      {status === 'error' && errorInfo && (
        <div className="contact-alert" role="alert">
          <span className="contact-alert-badge">
            {errorInfo.type === 'duplicate' && <i className="bi bi-clock-history"></i>}
            {errorInfo.type === 'rate_limit' && <i className="bi bi-shield-exclamation"></i>}
            {errorInfo.type === 'blacklist' && <i className="bi bi-slash-circle"></i>}
            {errorInfo.type === 'validation' && <i className="bi bi-exclamation-triangle-fill"></i>}
            {errorInfo.type === 'unknown' && <i className="bi bi-bug-fill"></i>}
          </span>
          <div>
            <div className="font-display font-extrabold text-sm mb-1" style={{ letterSpacing: '-0.02em' }}>
              {errorInfo.type === 'duplicate' && 'Mensaje duplicado'}
              {errorInfo.type === 'rate_limit' && 'Limite diario alcanzado'}
              {errorInfo.type === 'blacklist' && 'Email no permitido'}
              {errorInfo.type === 'validation' && 'Revisa el formulario'}
              {errorInfo.type === 'unknown' && 'Ocurrio un error'}
            </div>
            <div className="text-xs text-ink-muted" style={{ lineHeight: '1.45' }}>
              {errorInfo.message}
            </div>
            {errorInfo.type === 'rate_limit' && (
              <div className="text-xs mt-2" style={{ borderTop: '2px dashed var(--color-border-muted)', paddingTop: '0.5rem' }}>
                <i className="bi bi-info-circle"></i>{' '}
                Espera 24 horas o escribenos directamente por WhatsApp.
              </div>
            )}
            {errorInfo.type === 'duplicate' && (
              <div className="text-xs mt-2" style={{ borderTop: '2px dashed var(--color-border-muted)', paddingTop: '0.5rem' }}>
                <i className="bi bi-info-circle"></i>{' '}
                Si necesitas corregir algo, espera 30 minutos.
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid-2 mb-4">
        <div className="form-group">
          <label className="form-label" htmlFor="name">
            Nombre <span style={{ color: 'var(--color-accent-2)' }}>*</span>
          </label>
          <input
            className="form-input"
            id="name"
            name="name"
            type="text"
            placeholder="Tu nombre"
            autoComplete="name"
            required
            value={form.name}
            onChange={(e) => update('name', e.target.value)}
            maxLength={255}
          />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="email">
            Email <span style={{ color: 'var(--color-accent-2)' }}>*</span>
          </label>
          <input
            className="form-input"
            id="email"
            name="email"
            type="email"
            placeholder="tu@email.com"
            autoComplete="email"
            required
            value={form.email}
            onChange={(e) => update('email', e.target.value)}
            maxLength={255}
          />
        </div>
      </div>

      <div className="grid-2 mb-4">
        <div className="form-group">
          <label className="form-label" htmlFor="phone">
            Telefono
          </label>
          <input
            className="form-input"
            id="phone"
            name="phone"
            type="tel"
            placeholder="+57 300 0000000"
            autoComplete="tel"
            value={form.phone ?? ''}
            onChange={(e) => update('phone', e.target.value)}
            maxLength={30}
          />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="country">
            Pais
          </label>
          <select
            className="form-input"
            id="country"
            name="country"
            value={form.country ?? ''}
            autoComplete="country"
            onChange={(e) => update('country', e.target.value)}
          >
            <option value="">Selecciona tu pais</option>
            <option value="Colombia">Colombia</option>
            <option value="Venezuela">Venezuela</option>
          </select>
        </div>
      </div>

      <div className="form-group mb-6">
        <label className="form-label" htmlFor="message">
          Mensaje <span style={{ color: 'var(--color-accent-2)' }}>*</span>
        </label>
        <textarea
          className="form-textarea"
          id="message"
          name="message"
          placeholder="Cuentanos sobre tu negocio, que necesitas automatizar..."
          required
          value={form.message}
          onChange={(e) => update('message', e.target.value)}
          maxLength={2000}
        />
      </div>

      <button
        type="submit"
        className="btn btn-primary btn-lg w-full"
        disabled={status === 'submitting'}
      >
        {status === 'submitting' ? (
          <>
            <span className="loading-spinner" /> Enviando...
          </>
        ) : (
          <>
            Enviar mensaje <span style={{ fontSize: '1.2em' }}>&#8594;</span>
          </>
        )}
      </button>

      <style>{`
        .contact-alert {
          display: flex;
          gap: 0.75rem;
          padding: 0.85rem 1rem;
          margin-bottom: 1rem;
          border: 3px solid var(--color-border);
          background: var(--color-accent-2);
          color: #fff;
        }
        .contact-alert-badge {
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 2rem;
          height: 2rem;
          background: #fff;
          color: var(--color-accent-2);
          border: 2px solid #fff;
          font-size: 1rem;
        }
        .contact-alert .text-ink-muted {
          color: rgba(255,255,255,0.8);
        }
      `}</style>
    </form>
  );
}