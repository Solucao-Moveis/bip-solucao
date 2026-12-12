import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertTriangle, Archive, ArchiveRestore, Boxes, Calculator, Eraser, Pencil, Plus, Search, Trash2, Truck } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { EmbalagemDialog } from "@/components/programacao/EmbalagemDialog";
import { FecharCarregamentoDialog } from "@/components/programacao/FecharCarregamentoDialog";
import { listCaminhoes, tamanhoCaminhao, type Caminhao } from "@/lib/cadastros";
import {
  ALTURA_PADRAO_CAMINHAO,
  capacidadeCaminhao,
  deleteEmbalagem,
  fmtNum,
  listEmbalagens,
  m3Pacote,
  setEmbalagemAtiva,
  temMedida,
  type Embalagem,
} from "@/lib/embalagens";

export const Route = createFileRoute("/programacao")({
  head: () => ({ meta: [{ title: "Programação" }] }),
  component: ProgramacaoPage,
});

// uid: o mesmo produto pode entrar mais de uma vez na simulação
// und: unidades digitadas à mão (pacote incompleto); vazio = pacotes × und/pct do cadastro
interface Linha { uid: string; embalagemId: string; pacotes: string; und?: string; }
const novaLinha = (embalagemId: string): Linha => ({ uid: crypto.randomUUID(), embalagemId, pacotes: "" });
interface Rascunho { caminhaoId: string; linhas: Linha[]; }

const RASCUNHO_KEY = "bip.programacao.rascunho";
function lerRascunho(): Rascunho {
  try {
    const r = JSON.parse(localStorage.getItem(RASCUNHO_KEY) ?? "null");
    if (r && Array.isArray(r.linhas)) {
      // rascunho antigo não tinha uid
      return { caminhaoId: r.caminhaoId ?? "", linhas: r.linhas.map((l: Linha) => ({ ...l, uid: l.uid ?? crypto.randomUUID() })) };
    }
  } catch { /* sem rascunho */ }
  return { caminhaoId: "", linhas: [] };
}
function gravarRascunho(r: Rascunho) {
  try { localStorage.setItem(RASCUNHO_KEY, JSON.stringify(r)); } catch { /* navegador sem storage */ }
}

const medidaTxt = (e: Embalagem) =>
  temMedida(e) ? `${[e.altura_m, e.largura_m, e.comprimento_m].map((v) => String(Number(v)).replace(".", ",")).join(" × ")} m` : "sem medida";

function ProgramacaoPage() {
  const navigate = useNavigate();
  const [embalagens, setEmbalagens] = useState<Embalagem[]>([]);
  const [caminhoes, setCaminhoes] = useState<Caminhao[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [rasc, setRasc] = useState<Rascunho>({ caminhaoId: "", linhas: [] });
  const [pronto, setPronto] = useState(false);

  const [busca, setBusca] = useState("");
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [dlgEmb, setDlgEmb] = useState<{ open: boolean; item: Embalagem | null; codigo?: string; daSimulacao?: boolean }>({ open: false, item: null });
  const [dlgFechar, setDlgFechar] = useState(false);

  // aba Medidas
  const [buscaMed, setBuscaMed] = useState("");
  const [soSemMedida, setSoSemMedida] = useState(false);
  const [verArquivadas, setVerArquivadas] = useState(false);

  const load = async () => {
    setErro("");
    try {
      const [e, c] = await Promise.all([listEmbalagens(true), listCaminhoes()]);
      setEmbalagens(e);
      setCaminhoes(c);
    } catch (e: any) {
      setErro(e?.message ?? "Não foi possível carregar as medidas.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); setRasc(lerRascunho()); setPronto(true); }, []);
  useEffect(() => { if (pronto) gravarRascunho(rasc); }, [rasc, pronto]);

  const ativas = useMemo(() => embalagens.filter((e) => e.ativo), [embalagens]);
  const porId = useMemo(() => new Map(embalagens.map((e) => [e.id, e])), [embalagens]);
  const caminhao = caminhoes.find((c) => c.id === rasc.caminhaoId) ?? null;
  const capacidade = capacidadeCaminhao(caminhao);

  // ---------- linhas calculadas ----------
  const linhas = rasc.linhas
    .map((l) => {
      const e = porId.get(l.embalagemId);
      const pct = parseInt(l.pacotes, 10) || 0;
      if (!e) return null;
      const undPadrao = pct * e.und_por_pacote;
      const undManual = l.und !== undefined && l.und !== "" ? parseInt(l.und, 10) : null;
      return { ...l, e, pct, undPadrao, undManual, und: undManual ?? undPadrao, m3: pct * m3Pacote(e), und_txt: l.und ?? String(undPadrao) };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  const totalM3 = linhas.reduce((s, l) => s + l.m3, 0);
  const totalPct = linhas.reduce((s, l) => s + l.pct, 0);
  const totalUnd = linhas.reduce((s, l) => s + l.und, 0);
  const semMedidaNaConta = linhas.filter((l) => l.pct > 0 && !temMedida(l.e));
  const ocup = capacidade > 0 ? (totalM3 / capacidade) * 100 : 0;
  const sobra = capacidade - totalM3;
  const ultima = [...linhas].reverse().find((l) => temMedida(l.e));
  const cabemMais = ultima && capacidade > 0 && sobra > 0 ? Math.floor(sobra / m3Pacote(ultima.e)) : 0;
  const corBarra = ocup > 100 ? "bg-red-500" : ocup >= 90 ? "bg-amber-500" : "bg-emerald-500";

  const setLinhas = (fn: (l: Linha[]) => Linha[]) => setRasc((r) => ({ ...r, linhas: fn(r.linhas) }));
  const adicionar = (e: Embalagem) => {
    setLinhas((ls) => [...ls, novaLinha(e.id)]);
    setBusca("");
    setBuscaAberta(false);
  };

  const q = busca.trim().toUpperCase();
  const sugestoes = useMemo(
    () => (q ? ativas.filter((e) => e.product.code.toUpperCase().includes(q) || e.product.name.toUpperCase().includes(q) || e.tipo_pacote.includes(q)) : ativas).slice(0, 12),
    [ativas, q],
  );

  const resumo = `${fmtNum(totalM3)} m³${capacidade > 0 ? ` de ${fmtNum(capacidade, 1)} m³ (${fmtNum(ocup, 0)}%)` : ""}`;
  // Ao fechar, linhas do mesmo produto com o mesmo und/pct viram um item só (pacotes somados).
  // Unidades digitadas à mão: os pacotes se dividem em até 2 grupos com und/pct inteiro
  // (ex.: 16 pct e 31 und = 15 pct de 2 und + 1 pct de 1 und).
  const itensFechar = Array.from(
    linhas
      .filter((l) => l.pct > 0)
      .flatMap((l) => {
        if (l.undManual === null) return [{ l, pct: l.pct, upp: l.e.und_por_pacote }];
        const base = Math.floor(l.und / l.pct);
        const resto = l.und - base * l.pct;
        return [
          { l, pct: l.pct - resto, upp: base },
          { l, pct: resto, upp: base + 1 },
        ].filter((g) => g.pct > 0);
      })
      .reduce((m, { l, pct, upp }) => {
        const chave = `${l.embalagemId}|${upp}`;
        const it = m.get(chave);
        if (it) it.quantity += pct;
        else {
          // rótulo diferente quando foge do padrão, para a bipagem saber qual pacote é qual
          const label = upp === l.e.und_por_pacote ? l.e.tipo_pacote : `${l.e.tipo_pacote} (${upp} und)`;
          m.set(chave, { productId: l.e.product_id, quantity: pct, unitsPerPackage: upp, packageLabel: label });
        }
        return m;
      }, new Map<string, { productId: string; quantity: number; unitsPerPackage: number; packageLabel: string }>())
      .values(),
  );

  // ---------- aba Medidas ----------
  const qm = buscaMed.trim().toUpperCase();
  const medFiltradas = embalagens.filter(
    (e) =>
      (verArquivadas || e.ativo) &&
      (!soSemMedida || !temMedida(e)) &&
      (!qm || e.product.code.toUpperCase().includes(qm) || e.product.name.toUpperCase().includes(qm) || e.tipo_pacote.includes(qm)),
  );
  const qtdSemMedida = ativas.filter((e) => !temMedida(e)).length;

  return (
    <AppLayout pageTitle="Programação">
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold">Programação</h1>
          <p className="text-sm text-muted-foreground">
            Simule a carga e veja quanto ocupa do caminhão. Se quiser, feche o carregamento direto daqui.
          </p>
        </div>
        {erro && <p className="text-sm text-destructive">{erro}</p>}

        <Tabs defaultValue="simular">
          <TabsList>
            <TabsTrigger value="simular"><Calculator className="h-4 w-4 mr-1.5" />Simular</TabsTrigger>
            <TabsTrigger value="medidas">
              <Boxes className="h-4 w-4 mr-1.5" />Medidas das embalagens
              {qtdSemMedida > 0 && <Badge variant="secondary" className="ml-1.5">{qtdSemMedida} sem medida</Badge>}
            </TabsTrigger>
          </TabsList>

          {/* ======================= SIMULAR ======================= */}
          <TabsContent value="simular" className="space-y-4 pt-2">
            <Card>
              <CardContent className="grid gap-4 p-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs flex items-center gap-1"><Truck className="h-3.5 w-3.5" />Caminhão (opcional)</Label>
                  <select
                    value={rasc.caminhaoId}
                    onChange={(e) => setRasc((r) => ({ ...r, caminhaoId: e.target.value }))}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                  >
                    <option value="">Só estudo, sem caminhão</option>
                    {caminhoes.map((c) => (
                      <option key={c.id} value={c.id}>{c.placa}{tamanhoCaminhao(c) ? ` · ${tamanhoCaminhao(c)}` : ""}</option>
                    ))}
                  </select>
                  {caminhao && (
                    <p className="text-xs text-muted-foreground">
                      {capacidade > 0
                        ? <>Capacidade <b className="text-foreground">{fmtNum(capacidade, 1)} m³</b>{!caminhao.altura_m && ` (altura padrão ${String(ALTURA_PADRAO_CAMINHAO).replace(".", ",")} m)`}</>
                        : "Caminhão sem comprimento/largura cadastrados. Complete na aba Motoristas e Caminhões."}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs flex items-center gap-1"><Plus className="h-3.5 w-3.5" />Adicionar produto</Label>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      className="pl-8"
                      placeholder="Código ou descrição"
                      value={busca}
                      autoComplete="off"
                      onChange={(e) => { setBusca(e.target.value); setBuscaAberta(true); }}
                      onFocus={() => setBuscaAberta(true)}
                      onBlur={() => setTimeout(() => setBuscaAberta(false), 150)}
                    />
                    {buscaAberta && (
                      <div className="absolute z-50 mt-1 w-full max-h-72 overflow-auto rounded-md border bg-popover text-popover-foreground shadow-md">
                        {sugestoes.length === 0 ? (
                          loading ? (
                          <p className="px-3 py-2 text-sm text-muted-foreground">Carregando...</p>
                        ) : (
                          <button
                            type="button"
                            className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-sm font-medium text-primary hover:bg-accent"
                            onMouseDown={(ev) => ev.preventDefault()}
                            onClick={() => { setBuscaAberta(false); setDlgEmb({ open: true, item: null, codigo: busca, daSimulacao: true }); }}
                          >
                            <Plus className="h-4 w-4" />Não achou? Cadastrar {busca.trim() ? `"${busca.trim().toUpperCase()}"` : "produto e medida"}
                          </button>
                        )
                        ) : sugestoes.map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-accent"
                            onMouseDown={(ev) => ev.preventDefault()}
                            onClick={() => adicionar(e)}
                          >
                            <span><b className="font-mono">{e.product.code}</b> · {e.tipo_pacote}</span>
                            <span className="text-xs text-muted-foreground">{e.product.name} · {medidaTxt(e)} · {e.und_por_pacote} und/pct</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {linhas.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum produto na simulação. Busque pelo código acima.</p>
            ) : (
              <div className="space-y-2">
                {linhas.map((l) => (
                  <Card key={l.uid}>
                    <CardContent className="grid grid-cols-12 items-center gap-2 p-3">
                      <div className="col-span-12 sm:col-span-6">
                        <p className="text-sm"><b className="font-mono">{l.e.product.code}</b> · <span className="font-medium">{l.e.tipo_pacote}</span></p>
                        <p className="text-xs text-muted-foreground truncate">{l.e.product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {temMedida(l.e)
                            ? <>{medidaTxt(l.e)} = {fmtNum(m3Pacote(l.e), 3)} m³/pct · {l.e.und_por_pacote} und/pct</>
                            : <span className="inline-flex items-center gap-1 text-amber-600"><AlertTriangle className="h-3 w-3" />sem medida, conta 0 m³
                                <button type="button" className="ml-1 underline" onClick={() => setDlgEmb({ open: true, item: l.e })}>cadastrar medida</button></span>}
                        </p>
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <Label className="text-[11px] text-muted-foreground">Pacotes</Label>
                        <Input
                          inputMode="numeric"
                          value={l.pacotes}
                          placeholder="0"
                          onChange={(ev) => setLinhas((ls) => ls.map((x) => (x.uid === l.uid ? { ...x, pacotes: ev.target.value.replace(/\D/g, ""), und: undefined } : x)))}
                        />
                      </div>
                      <div className="col-span-3 sm:col-span-1">
                        <Label className="text-[11px] text-muted-foreground">Und</Label>
                        <Input
                          inputMode="numeric"
                          className={l.undManual !== null ? "border-amber-500" : ""}
                          value={l.und_txt}
                          placeholder={String(l.undPadrao)}
                          title={`Padrão: ${l.undPadrao} und. Mude se algum pacote estiver incompleto.`}
                          onChange={(ev) => setLinhas((ls) => ls.map((x) => (x.uid === l.uid ? { ...x, und: ev.target.value.replace(/\D/g, "") } : x)))}
                        />
                        {l.undManual !== null && l.undManual !== l.undPadrao && (
                          <button
                            type="button"
                            className="text-[11px] text-muted-foreground underline"
                            onClick={() => setLinhas((ls) => ls.map((x) => (x.uid === l.uid ? { ...x, und: undefined } : x)))}
                          >padrão {l.undPadrao}</button>
                        )}
                      </div>
                      <div className="col-span-3 sm:col-span-2 text-right">
                        <p className="text-[11px] text-muted-foreground">m³</p>
                        <p className="text-sm font-semibold">{fmtNum(l.m3)}</p>
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-end">
                        <Button variant="ghost" size="icon" title="Tirar da simulação" onClick={() => setLinhas((ls) => ls.filter((x) => x.uid !== l.uid))}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {/* resumo fixo embaixo */}
            <div className="sticky bottom-[4.5rem] z-10 rounded-lg border bg-background/95 shadow-lg backdrop-blur md:bottom-4">
              <div className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <p className="text-sm">
                    <span className="text-2xl font-bold">{fmtNum(totalM3)} m³</span>
                    {capacidade > 0 && <span className="text-muted-foreground"> de {fmtNum(capacidade, 1)} m³</span>}
                    <span className="ml-3 text-muted-foreground">{totalPct} pacotes · {totalUnd} und</span>
                  </p>
                  {capacidade > 0 && (
                    <p className={`text-sm font-semibold ${sobra < 0 ? "text-red-600" : ""}`}>
                      {sobra >= 0 ? `Sobra ${fmtNum(sobra)} m³` : `Passou ${fmtNum(-sobra)} m³`}
                      {cabemMais > 0 && ultima && <span className="font-normal text-muted-foreground"> · cabem ~{cabemMais} pct de {ultima.e.product.code} {ultima.e.tipo_pacote}</span>}
                    </p>
                  )}
                </div>
                {capacidade > 0 && (
                  <div className="flex items-center gap-3">
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className={`h-full ${corBarra} transition-all`} style={{ width: `${Math.min(ocup, 100)}%` }} />
                    </div>
                    <span className="w-12 text-right text-sm font-bold">{fmtNum(ocup, 0)}%</span>
                  </div>
                )}
                {semMedidaNaConta.length > 0 && (
                  <p className="text-xs text-amber-600">{semMedidaNaConta.length} produto(s) sem medida não entram no m³. O total real é maior.</p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="ghost" size="sm" disabled={linhas.length === 0} onClick={() => { if (confirm("Limpar a simulação?")) setLinhas(() => []); }}>
                    <Eraser className="h-4 w-4 mr-1" />Limpar
                  </Button>
                  <Button
                    size="sm"
                    disabled={!caminhao || itensFechar.length === 0}
                    title={!caminhao ? "Escolha um caminhão para fechar o carregamento" : undefined}
                    onClick={() => setDlgFechar(true)}
                  >
                    <Truck className="h-4 w-4 mr-1" />Fechar carregamento
                  </Button>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* ======================= MEDIDAS ======================= */}
          <TabsContent value="medidas" className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => setDlgEmb({ open: true, item: null })}><Plus className="h-4 w-4 mr-1" />Nova medida</Button>
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input className="pl-8" placeholder="Buscar código, descrição ou tipo" value={buscaMed} onChange={(e) => setBuscaMed(e.target.value)} />
              </div>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input type="checkbox" checked={soSemMedida} onChange={(e) => setSoSemMedida(e.target.checked)} /> Só sem medida
              </label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input type="checkbox" checked={verArquivadas} onChange={(e) => setVerArquivadas(e.target.checked)} /> Mostrar arquivadas
              </label>
            </div>
            {loading ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : medFiltradas.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma medida encontrada.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {medFiltradas.map((e) => (
                  <Card key={e.id} className={e.ativo ? "" : "opacity-60"}>
                    <CardContent className="space-y-1.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm"><b className="font-mono">{e.product.code}</b> · <span className="font-medium">{e.tipo_pacote}</span></p>
                        {!e.ativo ? <Badge variant="secondary">Arquivada</Badge> : !temMedida(e) && <Badge className="bg-amber-100 text-amber-800">Sem medida</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2">{e.product.name}</p>
                      <p className="text-sm">
                        {temMedida(e) ? <>{medidaTxt(e)} · <b>{fmtNum(m3Pacote(e), 3)} m³</b>/pct</> : <span className="text-muted-foreground">sem medida</span>}
                        <span className="text-muted-foreground"> · {e.und_por_pacote} und/pct</span>
                      </p>
                      <div className="flex gap-2 pt-1">
                        <Button variant="outline" size="sm" onClick={() => setDlgEmb({ open: true, item: e })}><Pencil className="h-3.5 w-3.5 mr-1" />Editar</Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={async () => {
                            const desc = `${e.product.code} ${e.tipo_pacote}`;
                            if (e.ativo && !confirm(`Arquivar a medida ${desc}? Ela some da busca da simulação.`)) return;
                            await setEmbalagemAtiva(e.id, !e.ativo, desc);
                            load();
                          }}
                        >
                          {e.ativo ? <><Archive className="h-3.5 w-3.5 mr-1" />Arquivar</> : <><ArchiveRestore className="h-3.5 w-3.5 mr-1" />Restaurar</>}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="ml-auto text-destructive hover:text-destructive"
                          onClick={async () => {
                            const desc = `${e.product.code} ${e.tipo_pacote}`;
                            if (!confirm(`Excluir a medida ${desc} de vez?`)) return;
                            try { await deleteEmbalagem(e.id, desc); } catch (err: any) { alert(err?.message ?? "Não foi possível excluir."); }
                            load();
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1" />Excluir
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <EmbalagemDialog
        open={dlgEmb.open}
        onOpenChange={(o) => setDlgEmb((d) => ({ ...d, open: o }))}
        initial={dlgEmb.item}
        codigoSugerido={dlgEmb.codigo}
        onSaved={(id) => {
          if (dlgEmb.daSimulacao) {
            setLinhas((ls) => [...ls, novaLinha(id)]);
            setBusca("");
          }
          load();
        }}
      />
      {caminhao && (
        <FecharCarregamentoDialog
          open={dlgFechar}
          onOpenChange={setDlgFechar}
          caminhao={caminhao}
          itens={itensFechar}
          resumo={resumo}
          onCriado={(id) => {
            setRasc({ caminhaoId: "", linhas: [] });
            navigate({ to: "/loading/$orderId", params: { orderId: id } });
          }}
        />
      )}
    </AppLayout>
  );
}
