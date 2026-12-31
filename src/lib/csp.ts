/**
 * Content-Security-Policy para <meta http-equiv="Content-Security-Policy">.
 * GitHub Pages no permite cabeceras HTTP propias, asi que esta meta actua como
 * linea base (en Cloudflare se puede reforzar con cabeceras reales via _headers).
 * Nota: frame-ancestors no se aplica desde <meta>; el admin usa framebuster JS.
 */
export const CSP_META = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://unpkg.com https://cdnjs.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com",
  "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net data:",
  "img-src 'self' data: https:",
  "connect-src 'self' https://dbeljxhhowaputratkqu.supabase.co https://*.supabase.co wss://*.supabase.co",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');
