// Contas do painel, sem tela, para poderem ser testadas.
export const META = 15;
export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const nomePeriodo = (p) => (p.length === 4 ? `${p}, o ano todo` : `${MESES[p.slice(5) - 1]} de ${p.slice(0, 4)}`);
const fuso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });
export const diaBR = (iso) => fuso.format(new Date(iso));
export const br = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;

export function diasDoPeriodo(p, ate) {
  const [a, m] = p.split('-').map(Number), out = [];
  for (let t = Date.UTC(a, m ? m - 1 : 0, 1), f = m ? Date.UTC(a, m, 1) : Date.UTC(a + 1, 0, 1); t < f; t += 864e5) { const d = new Date(t).toISOString().slice(0, 10); if (d > ate) break; out.push(d); }
  return out;
}

// Soma ignorando dias sem leitura; devolve null quando não há nenhum, para nunca mostrar zero no lugar de "não sei".
export function soma(linhas, campo) {
  let s = 0, n = 0;
  for (const l of linhas) if (l[campo] !== null && l[campo] !== undefined) { s += l[campo]; n++; }
  return { total: n ? s : null, dias: n, media: n ? s / n : null };
}
export const valor = (linhas, campo) => { const r = soma(linhas, campo); return campo === 'alcance' ? r.media : r.total; };

export function resumoSeguidores(linhas) {
  const pares = linhas.filter((l) => l.novos_seguidores != null && l.deixaram_de_seguir != null);
  const totais = linhas.filter((l) => l.seguidores_total != null);
  return {
    novos: soma(linhas, 'novos_seguidores').total,
    sairam: soma(linhas, 'deixaram_de_seguir').total,
    saldo: pares.length ? pares.reduce((s, l) => s + l.novos_seguidores - l.deixaram_de_seguir, 0) : null,
    diasSaldo: pares.length,
    total: totais.length ? totais[totais.length - 1] : null,
  };
}

export function ritmo(publicacoes, dias, hoje) {
  const n = Object.fromEntries(dias.map((d) => [d, 0]));
  for (const p of publicacoes) if (p.tipo === 'reel' && p.dia in n) n[p.dia]++;
  const fechados = dias.filter((d) => d < hoje);
  const total = fechados.reduce((s, d) => s + n[d], 0);
  return { porDia: n, media: fechados.length ? total / fechados.length : null, naMeta: fechados.filter((d) => n[d] >= META).length, fechados: fechados.length };
}
