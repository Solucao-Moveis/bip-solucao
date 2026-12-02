import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MotoristaPicker } from "@/components/cadastros/Pickers";
import { createOrder } from "@/lib/loading-store";
import type { Caminhao } from "@/lib/cadastros";

export interface ItemFechamento {
  productId: string;
  quantity: number;
  unitsPerPackage: number;
  packageLabel: string;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

export function FecharCarregamentoDialog({
  open,
  onOpenChange,
  caminhao,
  itens,
  resumo,
  onCriado,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  caminhao: Caminhao;
  itens: ItemFechamento[];
  resumo: string;
  onCriado: (orderId: string) => void;
}) {
  const [f, setF] = useState({ motorista: "", pedido: "", carregamento: "", data: "", cidade: "", obs: "" });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) return;
    setErr("");
    setF((x) => ({ ...x, data: x.data || new Date().toISOString().split("T")[0], obs: `Programado na aba Programação: ${resumo}` }));
  }, [open, resumo]);

  const fechar = async () => {
    setErr("");
    if (!f.motorista.trim() || !f.pedido.trim() || !f.data) { setErr("Preencha motorista, número do pedido e data."); return; }
    setSaving(true);
    try {
      const order = await createOrder({
        orderNumber: f.pedido.trim(),
        loadingNumber: f.carregamento,
        items: itens.map((i) => ({ ...i, city: f.cidade.trim() || null })),
        driver: f.motorista.trim(),
        city: f.cidade.trim(),
        vehiclePlate: caminhao.placa,
        loadingDate: f.data,
        observations: f.obs,
      });
      onCriado(order.id);
    } catch (e: any) {
      setErr(e?.message ?? "Erro ao criar o carregamento");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Fechar carregamento</DialogTitle>
          <DialogDescription>
            Caminhão <b className="font-mono">{caminhao.placa}</b> · {itens.length} {itens.length === 1 ? "item" : "itens"} · {resumo}. Ao confirmar, o carregamento é criado e abre a tela de bipagem.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Motorista *"><MotoristaPicker value={f.motorista} onChange={(v) => setF({ ...f, motorista: v })} /></Field></div>
          <Field label="Número do pedido *"><Input value={f.pedido} onChange={(e) => setF({ ...f, pedido: e.target.value })} placeholder="Ex: PED-001" /></Field>
          <Field label="Nº do carregamento"><Input value={f.carregamento} onChange={(e) => setF({ ...f, carregamento: e.target.value })} placeholder="opcional" /></Field>
          <Field label="Data do carregamento *"><Input type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Field>
          <Field label="Cidade de entrega"><Input value={f.cidade} onChange={(e) => setF({ ...f, cidade: e.target.value })} placeholder="Ex: Teresina - PI" /></Field>
          <div className="sm:col-span-2"><Field label="Observações"><Textarea rows={2} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></Field></div>
        </div>
        {err && <p className="text-sm text-destructive">{err}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button onClick={fechar} disabled={saving}>{saving ? "Criando..." : "Criar carregamento"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
