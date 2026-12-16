// Puente: sirve el sitio de Pages (DESTINO) desde otra dirección. No guarda datos ni estado entre peticiones.
const ESPERA_MS = 20_000; // mayor que el límite de D1: deja pasar fotos y comprobantes de hasta 5 MB

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const destino = new URL(url.pathname + url.search, env.DESTINO);
    if (destino.origin !== env.DESTINO) return new Response('Ruta no válida.', { status: 400 });

    const headers = new Headers(request.headers);
    // El sitio exige que Origin sea el suyo. Solo se traduce el de esta dirección; cualquier otro pasa igual y recibe 403.
    if (headers.get('origin') === url.origin) headers.set('origin', env.DESTINO);

    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
    try {
      const r = await fetch(destino, { method: request.method, headers, body: request.body, redirect: 'manual', signal: corte.signal });
      const res = new Response(r.body, r);
      const lugar = res.headers.get('location');
      if (lugar) {
        const l = new URL(lugar, destino);
        if (l.origin === env.DESTINO) res.headers.set('location', url.origin + l.pathname + l.search + l.hash);
      }
      return res;
    } catch (e) {
      console.error('puente', request.method, url.pathname, e?.name);
      return new Response('Estamos tardando más de lo normal. Intenta de nuevo en un momento.', {
        status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '5' },
      });
    } finally {
      clearTimeout(reloj);
    }
  },
};
