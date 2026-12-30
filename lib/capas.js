import sharp from 'sharp';
import { gravarCapa, sql } from './banco.js';

// Os endereços do Instagram vencem em poucos dias: a capa é reduzida e guardada no banco.
const permitido = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)(cdninstagram\.com|fbcdn\.net)$/.test(x.hostname); } catch { return false; } };

export async function guardarCapas(linhas, prazo) {
  const alvo = [...new Map(linhas.filter((l) => permitido(l.capa_url)).map((l) => [l.codigo, l])).values()];
  const ja = new Set((await sql('select id from capas where id = any($1::text[])', [alvo.map((l) => l.codigo)])).map((l) => l.id));
  const fila = alvo.filter((l) => !ja.has(l.codigo));
  let i = 0, n = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (i < fila.length && Date.now() < prazo - 10000) {
      const l = fila[i++];
      try {
        const r = await fetch(l.capa_url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
        if (!r.ok || Number(r.headers.get('content-length')) > 8e6) continue;
        await gravarCapa(l.codigo, await sharp(Buffer.from(await r.arrayBuffer())).resize(360, 480, { fit: 'cover' }).webp({ quality: 68 }).toBuffer());
        n += 1;
      } catch { /* fica para a próxima atualização */ }
    }
  }));
  return n;
}
