import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { getProducts, type Product } from "@/lib/loading-store";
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
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: Embalagem | null;
  onSaved: () => void;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [f, setF] = useState({ product_id: "", tipo: "CONJUNTO", a: "", l: "", c: "", und: "2" });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (open && products.length === 0) getProducts().then(setProducts).catch(() => setProducts([]));
  }, [open, products.length]);

  useEffect(() => {
    if (!open) return;
    setErr("");
    setF({
      product_id: initial?.product_id ?? "",
      tipo: initial?.tipo_pacote ?? "CONJUNTO",
      a: fmt(initial?.altura_m ?? null),
      l: fmt(initial?.largura_m ?? null),
      c: fmt(initial?.comprimento_m ?? null),
      und: String(initial?.und_por_pacote ?? 2),
    });
  }, [open, initial]);

  const medidas = { altura_m: parseMetro(f.a), largura_m: parseMetro(f.l), comprimento_m: parseMetro(f.c) };
  const m3 = m3Pacote(medidas);
  const prodOrdenados = useMemo(() => [...products].sort((a, b) => a.code.localeCompare(b.code)), [products]);

  const salvar = async () => {
    setErr("");
    const preenchidas = [medidas.altura_m, medidas.largura_m, medidas.comprimento_m].filter((x) => x !== null).length;
    if (preenchidas > 0 && preenchidas < 3) { setErr("Preencha as 3 medidas, ou deixe as 3 em branco (sem medida)."); return; }
    setSaving(true);
    try {
      await saveEmbalagem({
        id: initial?.id,
        product_id: f.product_id,
        tipo_pacote: f.tipo,
        ...medidas,
        und_por_pacote: parseInt(f.und, 10) || 1,
        codigo: products.find((p) => p.id === f.product_id)?.code ?? initial?.product.code,
      });
      onSaved();
      onOpenChange(false);
    } catch (e: any) {
      setErr(e?.message ?? "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar medida da embalagem" : "Cadastrar medida da embalagem"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Produto *">
            <select
              value={f.product_id}
              disabled={!!initial}
              onChange={(e) => setF({ ...f, product_id: e.target.value })}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm disabled:opacity-70"
            >
              <option value="">Selecione</option>
              {initial && !products.some((p) => p.id === initial.product_id) && (
                <option value={initial.product_id}>{initial.product.code} · {initial.product.name}</option>
              )}
              {prodOrdenados.map((p) => (
                <option key={p.id} value={p.id}>{p.code} · {p.name}</option>
              ))}
            </select>
          </Field>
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
          <Button onClick={salvar} disabled={saving || !f.product_id || !f.tipo.trim()}>{saving ? "Salvando..." : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
