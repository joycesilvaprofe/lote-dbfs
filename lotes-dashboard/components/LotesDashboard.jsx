"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const PAGE_SIZE = 20;

function formatarData(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("pt-BR");
}

const ORDEM_MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

// Ordena valores no formato "Mmm/AA" (ex: "Jan/26") cronologicamente
function chaveOrdenacaoMes(mes) {
  const [abrev, ano] = String(mes).split("/");
  const idxMes = ORDEM_MESES.indexOf(abrev);
  return `${ano || "00"}-${String(idxMes >= 0 ? idxMes : 0).padStart(2, "0")}`;
}

const STATUS_EMITIDO = "Emitido";
const STATUS_CORES = {
  Emitido: "bg-emerald-100 text-emerald-700",
  "Falha ao Emitir": "bg-red-100 text-red-700",
  Pendente: "bg-amber-100 text-amber-700",
  AGUARDANDO_PAGAMENTO: "bg-sky-100 text-sky-700",
  "Sem status": "bg-slate-100 text-slate-600",
};

// boleto.valor no DynamoDB vem como número (1664.48). Se algum registro antigo vier
// como string em formato BR ("1.234,56"), converte; número já correto passa direto.
function paraNumero(valorBruto) {
  if (valorBruto === null || valorBruto === undefined || valorBruto === "") return null;
  if (typeof valorBruto === "number") return Number.isNaN(valorBruto) ? null : valorBruto;
  const numero = Number(String(valorBruto).replace(/\./g, "").replace(",", "."));
  return Number.isNaN(numero) ? null : numero;
}

// Formata número JS (1234.56) para string BR com vírgula decimal (Excel pt-BR)
function paraTextoBr(numero) {
  if (numero === null || numero === undefined) return "0";
  return numero.toFixed(2).replace(".", ",");
}

function formatarMoeda(valor) {
  if (valor === null || valor === undefined) return "-";
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function extrairLinha(item) {
  const parceiro = item?.segurados?.[0]?.parceiro || item?.name || "-";
  const produtos = Array.isArray(item?.planos)
    ? item.planos.map((p) => p.plano).filter(Boolean).join(", ")
    : "-";
  const status = item?.statusGeral || item?.status || "Sem status";
  return {
    id: item?.id || item?.name,
    nome: item?.name || "-",
    parceiro,
    produtos: produtos || "-",
    criadoEm: item?.createdAt,
    mes: item?.mes || "Sem mês",
    status,
    emitido: status === STATUS_EMITIDO,
    boletoUrl: item?.boleto?.url || null,
    boletoNossoNumero: item?.boleto?.nossoNumero || null,
    valor: paraNumero(item?.boleto?.valor),
    raw: item,
  };
}

// Excel em pt-BR usa ";" como separador de CSV (a vírgula é o separador decimal),
// então abrir um CSV separado por "," faz tudo cair numa coluna só.
const CSV_SEPARADOR = ";";

// Envolve o valor em ="..." para o Excel tratar como texto literal, sem
// converter para número/data (evita perder zeros à esquerda e cortar dígitos
// de números longos como o nosso-número do boleto, que passa dos 15 dígitos
// de precisão que o Excel suporta para números).
function textoLiteral(valor) {
  if (!valor) return "";
  return `="${valor}"`;
}

function celulaCsv(valor) {
  return `"${String(valor ?? "").replace(/"/g, '""')}"`;
}

function baixarCsv(linhas, sufixoArquivo = "") {
  const cabecalho = ["Nome", "Parceiro", "Produtos", "Status", "Mês", "Criado em", "Valor (R$)", "Nosso número boleto"];
  const linhasCsv = linhas.map((l) =>
    [
      l.nome,
      l.parceiro,
      l.produtos,
      l.status,
      textoLiteral(l.mes),
      formatarData(l.criadoEm),
      paraTextoBr(l.valor),
      textoLiteral(l.boletoNossoNumero),
    ]
      .map(celulaCsv)
      .join(CSV_SEPARADOR)
  );
  const csv = [cabecalho.map(celulaCsv).join(CSV_SEPARADOR), ...linhasCsv].join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `lotes${sufixoArquivo}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function LotesDashboard() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busca, setBusca] = useState("");
  const [parceiroFiltro, setParceiroFiltro] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("");
  const [mesFiltro, setMesFiltro] = useState("");
  const [pagina, setPagina] = useState(1);
  const [linhaAberta, setLinhaAberta] = useState(null);

  async function carregar() {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/lotes");
      const json = await resp.json();
      if (json.status !== "Sucesso") throw new Error(json.mensagem || "Erro ao buscar lotes");
      setItems(json.data || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  const linhas = useMemo(() => items.map(extrairLinha), [items]);

  const parceiros = useMemo(
    () => Array.from(new Set(linhas.map((l) => l.parceiro))).sort(),
    [linhas]
  );

  const statusDisponiveis = useMemo(
    () => Array.from(new Set(linhas.map((l) => l.status))).sort(),
    [linhas]
  );

  const mesesDisponiveis = useMemo(
    () =>
      Array.from(new Set(linhas.map((l) => l.mes))).sort(
        (a, b) => chaveOrdenacaoMes(a).localeCompare(chaveOrdenacaoMes(b))
      ),
    [linhas]
  );

  const linhasFiltradas = useMemo(() => {
    return linhas
      .filter((l) =>
        parceiroFiltro ? l.parceiro === parceiroFiltro : true
      )
      .filter((l) => (statusFiltro ? l.status === statusFiltro : true))
      .filter((l) => (mesFiltro ? l.mes === mesFiltro : true))
      .filter((l) => {
        if (!busca) return true;
        const alvo = `${l.nome} ${l.parceiro} ${l.produtos}`.toLowerCase();
        return alvo.includes(busca.toLowerCase());
      })
      .sort((a, b) => (a.criadoEm < b.criadoEm ? 1 : -1));
  }, [linhas, parceiroFiltro, statusFiltro, mesFiltro, busca]);

  const porStatus = useMemo(() => {
    const mapa = {};
    linhasFiltradas.forEach((l) => {
      mapa[l.status] = (mapa[l.status] || 0) + 1;
    });
    return Object.entries(mapa)
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total);
  }, [linhasFiltradas]);

  const totalEmitidos = linhasFiltradas.filter((l) => l.emitido).length;
  const totalNaoEmitidos = linhasFiltradas.length - totalEmitidos;
  const valorTotal = linhasFiltradas.reduce((soma, l) => soma + (l.valor || 0), 0);

  const totalPaginas = Math.max(1, Math.ceil(linhasFiltradas.length / PAGE_SIZE));
  const linhasPagina = linhasFiltradas.slice(
    (pagina - 1) * PAGE_SIZE,
    pagina * PAGE_SIZE
  );

  const porParceiro = useMemo(() => {
    const mapa = {};
    linhasFiltradas.forEach((l) => {
      mapa[l.parceiro] = (mapa[l.parceiro] || 0) + 1;
    });
    return Object.entries(mapa)
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [linhasFiltradas]);

  const resumoMensal = useMemo(() => {
    const mapa = {};
    linhasFiltradas.forEach((l) => {
      if (!mapa[l.mes]) {
        mapa[l.mes] = { mes: l.mes, totalLotes: 0, totalEmitidos: 0, valorTotal: 0 };
      }
      mapa[l.mes].totalLotes += 1;
      mapa[l.mes].totalEmitidos += l.emitido ? 1 : 0;
      mapa[l.mes].valorTotal += l.valor || 0;
    });
    return Object.values(mapa).sort(
      (a, b) => chaveOrdenacaoMes(a.mes).localeCompare(chaveOrdenacaoMes(b.mes))
    );
  }, [linhasFiltradas]);

  const porMes = useMemo(
    () => resumoMensal.map((m) => ({ name: m.mes, total: m.totalLotes })),
    [resumoMensal]
  );

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Lotes (DynamoDB)</h1>
        <div className="flex gap-2">
          <button
            onClick={carregar}
            className="rounded-md bg-slate-800 px-3 py-2 text-sm text-white hover:bg-slate-700"
          >
            Atualizar
          </button>
          <button
            onClick={() => {
              const sufixo = [mesFiltro, statusFiltro].filter(Boolean).join("_");
              baixarCsv(linhasFiltradas, sufixo ? `_${sufixo.replace(/[\s/]/g, "-")}` : "");
            }}
            disabled={linhasFiltradas.length === 0}
            className="rounded-md bg-emerald-600 px-3 py-2 text-sm text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            Exportar planilha (CSV)
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
          Erro ao carregar lotes: {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <CardResumo titulo="Total de lotes" valor={linhasFiltradas.length} />
        <CardResumo titulo="Emitidos" valor={totalEmitidos} tom="text-emerald-600" />
        <CardResumo titulo="Não emitidos" valor={totalNaoEmitidos} tom="text-amber-600" />
        <CardResumo titulo="Valor total" valor={formatarMoeda(valorTotal)} tom="text-sky-700" />
        <CardResumo titulo="Parceiros distintos" valor={parceiros.length} />
        <CardResumo
          titulo="Lotes últimos 30 dias"
          valor={
            linhasFiltradas.filter((l) => {
              if (!l.criadoEm) return false;
              const dias = (Date.now() - new Date(l.criadoEm).getTime()) / 86400000;
              return dias <= 30;
            }).length
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-lg bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-medium text-slate-600">Lotes por status</h2>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={porStatus}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={60} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="total" fill="#16a34a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="rounded-lg bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-medium text-slate-600">Lotes por parceiro (top 10)</h2>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={porParceiro}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={60} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="total" fill="#334155" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="rounded-lg bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-medium text-slate-600">Lotes por mês</h2>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={porMes}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="total" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-lg bg-white shadow-sm">
        <h2 className="px-4 pt-4 text-sm font-medium text-slate-600">Resumo mensal</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">Mês</th>
                <th className="px-4 py-2">Lotes</th>
                <th className="px-4 py-2">Emitidos</th>
                <th className="px-4 py-2">Valor total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {resumoMensal.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-4 text-center text-slate-400">
                    Sem dados para o filtro atual
                  </td>
                </tr>
              )}
              {resumoMensal.map((m) => (
                <tr key={m.mes} className="hover:bg-slate-50">
                  <td className="px-4 py-2 font-medium">{m.mes}</td>
                  <td className="px-4 py-2">{m.totalLotes}</td>
                  <td className="px-4 py-2">{m.totalEmitidos}</td>
                  <td className="px-4 py-2 font-medium">{formatarMoeda(m.valorTotal)}</td>
                </tr>
              ))}
            </tbody>
            {resumoMensal.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-200 font-semibold">
                  <td className="px-4 py-2">Total</td>
                  <td className="px-4 py-2">{linhasFiltradas.length}</td>
                  <td className="px-4 py-2">{totalEmitidos}</td>
                  <td className="px-4 py-2">{formatarMoeda(valorTotal)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setPagina(1);
          }}
          placeholder="Buscar por nome, parceiro ou produto..."
          className="w-72 rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={parceiroFiltro}
          onChange={(e) => {
            setParceiroFiltro(e.target.value);
            setPagina(1);
          }}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Todos os parceiros</option>
          {parceiros.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          value={statusFiltro}
          onChange={(e) => {
            setStatusFiltro(e.target.value);
            setPagina(1);
          }}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Todos os status</option>
          {statusDisponiveis.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={mesFiltro}
          onChange={(e) => {
            setMesFiltro(e.target.value);
            setPagina(1);
          }}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Todos os meses</option>
          {mesesDisponiveis.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-100 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2">Nome</th>
              <th className="px-4 py-2">Parceiro</th>
              <th className="px-4 py-2">Produtos</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Mês</th>
              <th className="px-4 py-2">Criado em</th>
              <th className="px-4 py-2">Valor</th>
              <th className="px-4 py-2">Boleto</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-slate-400">
                  Carregando...
                </td>
              </tr>
            )}
            {!loading && linhasPagina.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-slate-400">
                  Nenhum lote encontrado
                </td>
              </tr>
            )}
            {linhasPagina.map((l) => (
              <Fragment key={l.id}>
                <tr className="hover:bg-slate-50">
                  <td className="px-4 py-2 font-medium">{l.nome}</td>
                  <td className="px-4 py-2">{l.parceiro}</td>
                  <td className="px-4 py-2">{l.produtos}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        STATUS_CORES[l.status] || STATUS_CORES["Sem status"]
                      }`}
                    >
                      {l.status}
                    </span>
                  </td>
                  <td className="px-4 py-2">{l.mes}</td>
                  <td className="px-4 py-2">{formatarData(l.criadoEm)}</td>
                  <td className="px-4 py-2 font-medium">{formatarMoeda(l.valor)}</td>
                  <td className="px-4 py-2">
                    {l.boletoUrl ? (
                      <a
                        href={l.boletoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-600 hover:underline"
                      >
                        abrir
                      </a>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      onClick={() => setLinhaAberta(linhaAberta === l.id ? null : l.id)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      {linhaAberta === l.id ? "ocultar" : "detalhes"}
                    </button>
                  </td>
                </tr>
                {linhaAberta === l.id && (
                  <tr>
                    <td colSpan={9} className="bg-slate-50 px-4 py-3">
                      <pre className="max-h-72 overflow-auto whitespace-pre-wrap text-xs text-slate-700">
                        {JSON.stringify(l.raw, null, 2)}
                      </pre>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>
          Página {pagina} de {totalPaginas} ({linhasFiltradas.length} lotes)
        </span>
        <div className="flex gap-2">
          <button
            onClick={() => setPagina((p) => Math.max(1, p - 1))}
            disabled={pagina <= 1}
            className="rounded-md border border-slate-300 px-3 py-1 disabled:opacity-40"
          >
            Anterior
          </button>
          <button
            onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
            disabled={pagina >= totalPaginas}
            className="rounded-md border border-slate-300 px-3 py-1 disabled:opacity-40"
          >
            Próxima
          </button>
        </div>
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
