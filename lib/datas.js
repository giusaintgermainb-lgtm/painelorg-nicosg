const FUSO = 'America/Sao_Paulo';
export const hojeBR = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(d);
export const somaDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// Hora de parede num fuso → instante. O Business Suite exporta os horários no fuso do Pacífico.
export function instante(ano, mes, dia, h, min, fuso) {
  const alvo = Date.UTC(ano, mes - 1, dia, h, min);
  const parede = (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(t)).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  };
  let t = alvo;
  for (let i = 0; i < 2; i++) t += alvo - parede(t);
  return new Date(t).toISOString();
}
