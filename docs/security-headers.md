# Cabeceras de seguridad — HookBloq (Cloudflare delante de GitHub Pages)

GitHub Pages **no permite** definir cabeceras HTTP propias. Para aplicarlas hay que
poner **Cloudflare** delante (proxy activo / nube naranja) y añadir las cabeceras
mediante **Transform Rules → Modify Response Header** o un **Cloudflare Worker**.

> Proxy del dominio: `hookbloq.github.io` (o el dominio propio) con SSL/TLS
> modo **Full (strict)** y **Always Use HTTPS** activado.

## Valores recomendados

| Cabecera | Valor |
|---|---|
| `Content-Security-Policy` | ver bloque CSP abajo |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `X-Permitted-Cross-Domain-Policies` | `none` |

### Content-Security-Policy

Los `<script is:inline>` de Astro y los scripts inline del admin requieren
`'unsafe-inline'` en `script-src` (el build es estático, no hay nonces). Los
dominios permitidos son los CDN realmente usados + el backend de Supabase.

> En GitHub Pages no se aplican cabeceras HTTP (y `_headers` solo lo usa
> Cloudflare Pages). Como mitigacion en el propio sitio se incluye
> `<meta http-equiv="Content-Security-Policy">` en los layouts/paginas y un
> framebuster JS en el admin. El `frame-ancestors` real sigue requiriendo
> Cloudflare delante.

```
default-src 'self';
script-src 'self' 'unsafe-inline' https://unpkg.com https://cdnjs.cloudflare.com;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com;
font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net data:;
img-src 'self' data: https:;
connect-src 'self' https://dbeljxhhowaputratkqu.supabase.co https://*.supabase.co wss://*.supabase.co;
frame-ancestors 'none';
base-uri 'self';
form-action 'self';
object-src 'none';
upgrade-insecure-requests
```

## Opción A — Transform Rule (recomendado, sin código)

Cloudflare dashboard → tu zona → **Rules → Transform Rules → Modify Response Header**
→ *Create rule*:

- **When incoming requests match**: `Hostname equals <tu-dominio>`
- **Then**: *Set static* para cada cabecera de la tabla (la CSP tal cual, en una línea).

## Opción B — Cloudflare Worker

```js
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://unpkg.com https://cdnjs.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com",
  "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net data:",
  "img-src 'self' data: https:",
  "connect-src 'self' https://dbeljxhhowaputratkqu.supabase.co https://*.supabase.co wss://*.supabase.co",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join('; ');

const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Permitted-Cross-Domain-Policies': 'none',
};

export default {
  async fetch(request, env) {
    const res = await fetch(request);
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
    return out;
  },
};
```

## Opción C — Cloudflare Pages

Si se migra el hosting a Cloudflare Pages, el archivo `public/_headers` del repo
ya contiene las mismas reglas y se aplica automáticamente.

## Subresource Integrity (SRI)

Los assets de terceros están pinneados por versión y ya llevan `integrity` +
`crossorigin="anonymous"`:

- `bootstrap-icons@1.11.3` (jsDelivr)
- `aos@2.3.1` css/js (unpkg)
- `trix@1.3.1` css/js (cdnjs)

Si se **actualiza la versión** de cualquiera de estas librerías hay que
**recalcular los hashes** `sha384-...` o el navegador bloqueará el recurso.
Google Fonts no admite SRI (servido dinámicamente); la CSP lo restringe.

## Manual (no configurable por API)

- **Supabase → Authentication → Password Security**: activar
  *Leaked password protection* (HaveIBeenPwned).
