# Lotes Dashboard

App local (Next.js) para visualizar os lotes gravados na tabela `lote-{ambiente}` do DynamoDB e gerar relatórios básicos (tabela filtrável, exportação CSV, gráficos por parceiro e por mês).

## Setup

```bash
npm install
cp .env.local.example .env.local
```

Preencha o `.env.local` com credenciais AWS que tenham permissão de `dynamodb:Scan` na tabela de lotes (as mesmas usadas no projeto `saas`, em `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN` e `AMBIENTE`).

## Rodar

```bash
npm run dev
```

Acesse http://localhost:3000

A consulta ao DynamoDB acontece só no servidor (`app/api/lotes/route.js`), então as credenciais AWS nunca chegam ao navegador.
'