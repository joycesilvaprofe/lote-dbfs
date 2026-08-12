"use client";

import { useEffect, useState } from "react";

function formatarBytes(bytes) {
  if (!bytes) return "-";
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatarData(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("pt-BR");
}

export default function BoletosOrfaos() {
  const [resultado, setResultado] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function carregar() {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/boletos-orfaos");
      const json = await resp.json();
      if (json.status !== "Sucesso") throw new Error(json.mensagem || "Erro ao buscar boletos órfãos");
      setResultado(json);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Boletos órfãos</h1>
          <p className="text-sm text-slate-500">
            Boletos que existem no S3 mas cujo <code>nossoNumero</code> não aparece no campo <code>boleto</code> de
            nenhum lote atual do DynamoDB. Isso costuma acontecer quando um lote é <strong>reemitido</strong> (novo
            boleto substitui o número antigo no registro, mas o PDF antigo continua no S3) — a tabela{" "}
            <code>lote-*</code> não tem função de exclusão no sistema hoje, então &quot;lote apagado&quot; não é a
            explicação mais provável para a maioria dos itens abaixo.
          </p>
        </div>
        <button
          onClick={carregar}
          className="rounded-md bg-slate-800 px-3 py-2 text-sm text-white hover:bg-slate-700"
        >
          Atualizar
        </button>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
          Erro ao consultar: {error}
          <div className="mt-1 text-xs text-red-600">
            Se o erro for de permissão, confirme que as credenciais em <code>.env.local</code> têm{" "}
            <code>s3:ListBucket</code> no bucket configurado em <code>AWS_BUCKET_BOLETO</code>.
          </div>
        </div>
      )}

      {resultado && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <CardResumo titulo="Boletos no S3" valor={resultado.totalBoletosS3} />
          <CardResumo titulo="Lotes ativos c/ boleto" valor={resultado.totalLotesAtivos} />
          <CardResumo titulo="Boletos órfãos" valor={resultado.totalOrfaos} tom="text-amber-600" />
        </div>
      )}

      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-100 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2">Nosso número</th>
              <th className="px-4 py-2">Chave S3</th>
              <th className="px-4 py-2">Tamanho</th>
              <th className="px-4 py-2">Modificado em</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                  Consultando S3 e DynamoDB...
                </td>
              </tr>
            )}
            {!loading && resultado && resultado.data.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                  Nenhum boleto órfão encontrado
                </td>
              </tr>
            )}
            {resultado?.data.map((b) => (
              <tr key={b.key} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-medium">{b.nossoNumero || "-"}</td>
                <td className="px-4 py-2 font-mono text-xs">{b.key}</td>
                <td className="px-4 py-2">{formatarBytes(b.tamanho)}</td>
                <td className="px-4 py-2">{formatarData(b.modificadoEm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CardResumo({ titulo, valor, tom = "text-slate-800" }) {
  return (
    <div className="rounded-lg bg-white p-4 shadow-sm">
      <p className="text-xs uppercase text-slate-500">{titulo}</p>
      <p className={`mt-1 text-2xl font-semibold ${tom}`}>{valor}</p>
    </div>
  );
}
