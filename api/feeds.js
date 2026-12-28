// Serverless RSS proxy para Vercel (/api/feeds?type=youtube | medium)
// Evita restricciones CORS y agrega caché de 5 minutos en el edge.

const FEEDS = {
  youtube: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCCtrtk0bACxL9EJ5mWhF4gQ',
  medium: 'https://medium.com/feed/@proyectosolar',
};

export default async function handler(req, res) {
  const type = req.query?.type;
  const targetUrl = FEEDS[type];

  if (!targetUrl) {
    return res.status(400).json({ error: 'Parámetro type inválido. Usa youtube o medium.' });
  }

  try {
    const upstream = await fetch(targetUrl, {
      headers: { 'User-Agent': 'ProyectoSolarBot/1.0 (+https://www.proyectosolar.com.co)' },
    });

    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `Upstream HTTP ${upstream.status}` });
    }

    const xml = await upstream.text();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).send(xml);
  } catch (err) {
    return res.status(502).json({ error: 'Error consultando el feed remoto' });
  }
}
