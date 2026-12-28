# Proyecto Solar — `www.proyectosolar.com.co`

Sitio web oficial de **Proyecto Solar**, construido con los recursos gráficos de la carpeta `img/` y sincronización automática con:

- **YouTube (`@TheSolarP`)**: cada vez que subas un nuevo video al canal (`UCCtrtk0bACxL9EJ5mWhF4gQ`), aparece automáticamente en la página principal con reproductor integrado.
- **Medium (`@proyectosolar`)**: sección **Artículos** conectada automáticamente al RSS de `https://medium.com/@proyectosolar`.

## Estructura del proyecto

- `index.html` — Estructura principal, SEO y Open Graph para `https://www.proyectosolar.com.co/`.
- `css/styles.css` — Estilos oscuros de archivo desclasificado con `img/Background-01.jpg`, `img/Nave.svg`, `img/Logo.svg` e `img/proyectosolar.png`.
- `js/config.js` — Archivo central de configuración (YouTube, Medium, Instagram, Newsletter y Aportes).
- `js/feeds.js` — Cargador automático de feeds RSS/Atom (usa `/api/feeds` en producción y proxies CORS como respaldo).
- `js/main.js` — Renderizado seguro, reproductor modal `<dialog>` y menú responsive.
- `api/feeds.js` — Función serverless lista para **Vercel**.
- `functions/api/feeds.js` — Función serverless lista para **Cloudflare Pages**.
- `CNAME`, `robots.txt`, `sitemap.xml` — Configuración para el dominio `www.proyectosolar.com.co`.

## Cómo publicar y conectar `www.proyectosolar.com.co`

La forma más rápida y gratuita (con HTTPS automático y soporte nativo para `/api/feeds`):

### Opción recomendada: Cloudflare Pages o Vercel
1. Sube esta carpeta a un repositorio de GitHub (o arrástrala directamente en Cloudflare Pages).
2. En el panel del proyecto, ve a **Custom Domains / Dominios personalizados** y agrega:
   - `www.proyectosolar.com.co`
   - `proyectosolar.com.co` (con redirección a `www.proyectosolar.com.co`)
3. En el panel DNS donde compraste `proyectosolar.com.co`, agrega los registros `CNAME` / `A` que te indique Cloudflare Pages o Vercel.
4. En pocos minutos el sitio quedará activo en `https://www.proyectosolar.com.co` con certificado SSL gratuito y actualización automática de videos y artículos.

## Personalización rápida

Edita únicamente `js/config.js` para actualizar:
- El enlace exacto de **Instagram** (`social.instagramUrl`).
- El endpoint de tu **Newsletter** (`newsletter.endpoint`, por ejemplo Formspree o Beehiiv).
- Enlaces adicionales de **Aportes** (`supportLinks`, por ejemplo Ko-fi, Patreon o Mercado Pago).
