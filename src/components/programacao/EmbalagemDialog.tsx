import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Plus, Search, X } from "lucide-react";
import { createProduct, getProducts, type Product } from "@/lib/loading-store";
import { parseMetro } from "@/lib/cadastros";
import { fmtNum, m3Pacote, saveEmbalagem, type Embalagem } from "@/lib/embalagens";

const TIPOS = ["CONJUNTO", "MESA", "CADEIRA", "MESA CENTRAL", "TAMPO", "COLUNA", "TRAVESSA", "BANCO"];
const fmt = (v: number | null) => (v === null || v === undefined ? "" : String(Number(v)).replace(".", ","));

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

export function EmbalagemDialog({
  open,
  onOpenChange,
  initial,
  codigoSugerido,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: Embalagem | null;
  /** texto digitado na busca da simulação: já abre procurando (ou cadastrando) esse código */
  codigoSugerido?: string;
  onSaved: (embalagemId: string) => void;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [f, setF] = useState({ product_id: "", tipo: "CONJUNTO", a: "", l: "", c: "", und: "2" });
  const [buscaProd, setBuscaProd] = useState("");
  const [listaAberta, setListaAberta] = useState(false);
  const [novo, setNovo] = useState<{ ativo: boolean; codigo: string; nome: string }>({ ativo: false, codigo: "", nome: "" });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (open) getProducts().then(setProducts).catch(() => setProducts([]));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setErr("");
    setListaAberta(false);
    setBuscaProd(initial ? "" : (codigoSugerido ?? "").trim());
    setNovo({ ativo: false, codigo: "", nome: "" });
    setF({
      product_id: initial?.product_id ?? "",
      tipo: initial?.tipo_pacote ?? "CONJUNTO",
      a: fmt(initial?.altura_m ?? null),
      l: fmt(initial?.largura_m ?? null),
      c: fmt(initial?.comprimento_m ?? null),
      und: String(initial?.und_por_pacote ?? 2),
    });
  }, [open, initial, codigoSugerido]);

  const medidas = { altura_m: parseMetro(f.a), largura_m: parseMetro(f.l), comprimento_m: parseMetro(f.c) };
  const m3 = m3Pacote(medidas);
  const escolhido = products.find((p) => p.id === f.product_id) ?? (initial ? { ...initial.product, id: initial.product_id } : null);

  const qp = buscaProd.trim().toUpperCase();
  const sugestoes = useMemo(
    () => (qp ? products.filter((p) => p.code.toUpperCase().includes(qp) || p.name.toUpperCase().includes(qp)) : products).slice(0, 30),
    [products, qp],
  );

  const abrirNovo = () => {
    const pareceCodigo = qp && !qp.includes(" ");
    setNovo({ ativo: true, codigo: pareceCodigo ? qp : "", nome: pareceCodigo ? "" : buscaProd.trim().toUpperCase() });
    setF((x) => ({ ...x, product_id: "" }));
    setListaAberta(false);
  };

  const salvar = async () => {
    setErr("");
    const preenchidas = [medidas.altura_m, medidas.largura_m, medidas.comprimento_m].filter((x) => x !== null).length;
    if (preenchidas > 0 && preenchidas < 3) { setErr("Preencha as 3 medidas, ou deixe as 3 em branco (sem medida)."); return; }
    let productId = f.product_id;
    let codigo = escolhido?.code;
    if (novo.ativo) {
      const cod = novo.codigo.trim().toUpperCase();
      const nome = novo.nome.trim().toUpperCase();
      if (!cod || !nome) { setErr("Informe o código e a descrição do produto novo."); return; }
      const existente = products.find((p) => p.code.toUpperCase() === cod);
      if (existente) { setErr(`O código ${cod} já existe (${existente.name}). Escolha ele na busca.`); return; }
      codigo = cod;
    }
    setSaving(true);
    try {
      if (novo.ativo) {
        try {
          const p = await createProduct({ code: codigo!, name: novo.nome.trim().toUpperCase() });
          productId = p.id;
        } catch (e: any) {
          if (e?.code === "23505") throw new Error(`O código ${codigo} já existe no BIP (pode estar desativado na Administração).`);
          throw e;
        }
      }
      const id = await saveEmbalagem({
        id: initial?.id,
        product_id: productId,
        tipo_pacote: f.tipo,
        ...medidas,
        und_por_pacote: parseInt(f.und, 10) || 1,
        codigo,
      });
      onSaved(id);
      onOpenChange(false);
    } catch (e: any) {
      setErr(e?.message ?? "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const podeSalvar = !!f.tipo.trim() && (novo.ativo ? !!novo.codigo.trim() && !!novo.nome.trim() : !!f.product_id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar medida da embalagem" : "Cadastrar medida da embalagem"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {initial ? (
            <Field label="Produto">
              <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm"><b className="font-mono">{initial.product.code}</b> · {initial.product.name}</p>
            </Field>
          ) : novo.ativo ? (
            <div className="space-y-2 rounded-md border border-dashed p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Produto novo</p>
                <Button variant="ghost" size="sm" onClick={() => setNovo({ ativo: false, codigo: "", nome: "" })}>
                  <X className="h-3.5 w-3.5 mr-1" />Escolher da lista
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Field label="Código *">
                  <Input value={novo.codigo} onChange={(e) => setNovo({ ...novo, codigo: e.target.value.toUpperCase() })} placeholder="14010375" />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Descrição *">
                    <Input value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value.toUpperCase() })} placeholder="CONJUNTO ALUNO..." />
                  </Field>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">O produto fica cadastrado no BIP e já pode ser usado nos carregamentos.</p>
            </div>
          ) : (
            <Field label="Produto *">
              {escolhido ? (
                <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                  <span><b className="font-mono">{escolhido.code}</b> · {escolhido.name}</span>
                  <Button variant="ghost" size="sm" onClick={() => { setF({ ...f, product_id: "" }); setListaAberta(true); }}>Trocar</Button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder="Buscar código ou descrição"
                    value={buscaProd}
                    autoComplete="off"
                    onChange={(e) => { setBuscaProd(e.target.value); setListaAberta(true); }}
                    onFocus={() => setListaAberta(true)}
                    onBlur={() => setTimeout(() => setListaAberta(false), 150)}
                  />
                  {listaAberta && (
                    <div className="absolute z-50 mt-1 w-full max-h-64 overflow-auto rounded-md border bg-popover text-popover-foreground shadow-md">
                      <button
                        type="button"
                        className="flex w-full items-center gap-1.5 border-b px-3 py-2 text-left text-sm font-medium text-primary hover:bg-accent"
                        onMouseDown={(ev) => ev.preventDefault()}
                        onClick={abrirNovo}
                      >
                        <Plus className="h-4 w-4" />Cadastrar produto novo{qp ? `: ${buscaProd.trim().toUpperCase()}` : ""}
                      </button>
                      {sugestoes.length === 0 ? (
                        <p className="px-3 py-2 text-sm text-muted-foreground">Nenhum produto com esse código.</p>
                      ) : sugestoes.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-accent"
                          onMouseDown={(ev) => ev.preventDefault()}
                          onClick={() => { setF({ ...f, product_id: p.id }); setListaAberta(false); }}
                        >
                          <b className="font-mono">{p.code}</b>
                          <span className="text-xs text-muted-foreground">{p.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Field>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tipo de pacote *">
              <Input list="tipos-pacote" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value.toUpperCase() })} />
              <datalist id="tipos-pacote">{TIPOS.map((t) => <option key={t} value={t} />)}</datalist>
            </Field>
            <Field label="Unidades por pacote *">
              <Input inputMode="numeric" value={f.und} onChange={(e) => setF({ ...f, und: e.target.value.replace(/\D/g, "") })} />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Altura (m)"><Input inputMode="decimal" value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} placeholder="0,93" /></Field>
            <Field label="Largura (m)"><Input inputMode="decimal" value={f.l} onChange={(e) => setF({ ...f, l: e.target.value })} placeholder="0,53" /></Field>
            <Field label="Comprimento (m)"><Input inputMode="decimal" value={f.c} onChange={(e) => setF({ ...f, c: e.target.value })} placeholder="0,68" /></Field>
          </div>
          <p className="text-sm text-muted-foreground">
            {m3 > 0 ? <>Cada pacote ocupa <b className="text-foreground">{fmtNum(m3, 3)} m³</b></> : "Sem medida: o pacote entra na simulação com 0 m³."}
          </p>
          {err && <p className="text-sm text-destructive">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={salvar} disabled={saving || !podeSalvar}>{saving ? "Salvando..." : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
