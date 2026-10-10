/**
 * Helpers de saneamiento para render en cliente/servidor.
 */

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapa caracteres especiales de HTML para interpolar en innerHTML/plantillas. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]!);
}

/**
 * Solo permite URLs http/https absolutas (o rutas internas que empiezan con "/").
 * Bloquea esquemas peligrosos como javascript:, data:, vbscript:
 */
export function isSafeUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const value = url.trim();
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  if (value.startsWith('//')) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
