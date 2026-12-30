# Painel do Instagram

Site em HTML com histórico permanente. Uma rotina diária consulta o [Windsor.ai](https://windsor.ai) e guarda os números num Postgres. Nada é apagado: um valor vazio nunca substitui um valor já guardado, e o que sai da janela de 30 dias do Windsor continua no banco.

> **Este repositório contém só código.** Dados da conta, senhas e chaves nunca devem entrar aqui.

## Colocar no ar

1. **Vercel:** *Add New > Project*, escolha este repositório e clique em *Deploy*. Não mude nenhuma configuração de build.
2. **Banco:** no projeto, *Storage > Create Database > Neon (Postgres)* e conecte ao projeto. A variável `DATABASE_URL` aparece sozinha. As tabelas são criadas no primeiro acesso.
3. **Variáveis:** em *Settings > Environment Variables*, cadastre:

   | Nome | O que é |
   |---|---|
   | `SENHA_PAINEL` | A senha para entrar no site (8 caracteres ou mais; prefira longa) |
   | `CRON_SECRET` | Um texto aleatório com 32 caracteres ou mais, que protege a rotina diária |
   | `WINDSOR_API_KEY` | A chave da API, na sua conta do Windsor.ai |
   | `WINDSOR_CONTA` | O id da conta do Instagram no Windsor (só números) |
   | `APIFY_TOKEN` | Opcional. Liga Trend, Em alta SG e a grade real do feed |
   | `GEMINI_API_KEY` | Opcional. Liga a classificação visual dos reels pela capa |

4. **Publicar de novo:** *Deployments > ⋯ > Redeploy*, para as variáveis valerem.
5. **Histórico:** entre no site, abra **Dados > Importar arquivos** e envie o arquivo do histórico. Depois clique em **Atualizar agora**.

## No dia a dia

- Abrir o painel também busca dados novos, se a última consulta tiver mais de 6 horas.
- A rotina roda perto das 7h, 14h e 20h (horário de Brasília) e relê os últimos 30 dias. Se falhar por alguns dias, a próxima recupera. O horário fica em `vercel.json`, em UTC.
- O site avisa no topo quando os dados estão há 3 dias ou mais sem atualizar. O motivo aparece em **Dados > Últimas atualizações**.
- **Visitas ao perfil** e **cliques no link** não vêm do Windsor. Exporte-os do Meta Business Suite de vez em quando e importe em **Dados**.
- Baixe uma **cópia de segurança** todo mês, na mesma página.
- Trocar `SENHA_PAINEL` ou `CRON_SECRET` encerra todas as sessões abertas.

## De onde vem cada número

- Os dados do Business Suite têm prioridade; o Windsor completa o que falta. Os dois últimos dias de cada exportação ficam provisórios e são atualizados pelo Windsor.
- As **interações** do Windsor saem um pouco menores que as do Business Suite (cerca de 8% nos dias comparados), porque a Meta conta de formas diferentes em cada lugar.
- Os números da conta incluem anúncios. Os de cada publicação são o total acumulado até a última leitura.
- As capas são baixadas do Instagram, reduzidas e guardadas no banco. Duração, chamada, preço e hashtags são lidos automaticamente de cada reel.
- **Trend**, **Em alta SG** e a grade do feed vêm do Apify, uma vez por dia, com teto de gasto por rodada. A classificação visual vem do Gemini, que olha a capa. As duas são opcionais.
- Uma publicação que estava numa leitura e some da leitura completa seguinte aparece como excluída ou arquivada.
- Stories só são lidos enquanto estão no ar (24 horas), então a rotina diária pode perder algum. A exportação do Business Suite completa.

## Rodar no computador

```bash
npm install
DATABASE_URL=postgres://... SENHA_PAINEL=... CRON_SECRET=... npm run local
npm test                                  # regras e leitura de arquivos
TESTE_DATABASE_URL=postgres://... npm test  # inclui o banco; ele APAGA o banco de teste
```
