import { gravarDias, gravarPublicacoes, registrar } from '../lib/banco.js';
import { lerBusinessSuite, lerCopia } from '../lib/arquivos.js';
import { hojeBR } from '../lib/datas.js';
import { falha, json, logado, protegido } from '../lib/sessao.js';

export default protegido(async (req) => {
  if (!logado(req)) return json({ erro: 'Entre com a senha.' }, 401);
  if (req.method !== 'POST') return json({ erro: 'Método não aceito.' }, 405);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.length || bytes.length > 4_000_000) throw falha('O arquivo precisa ter até 4 MB. Exporte um período menor.');
  // O Business Suite alterna entre UTF-8 e UTF-16
  const texto = new TextDecoder(bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(bytes);
  const { dias, publicacoes } = /^\s*\{/.test(texto.replace(/^\uFEFF/, '')) ? lerCopia(texto) : lerBusinessSuite(texto, hojeBR());
  if (!dias.length && !publicacoes.length) throw falha('Não encontrei nenhum dado neste arquivo.');
  const a = await gravarDias(dias), b = await gravarPublicacoes(publicacoes);
  const mensagem = [a && `${a} dias`, b && `${b} publicações`].filter(Boolean).join(' e ');
  await registrar('importacao', true, mensagem);
  return json({ ok: true, mensagem });
});
