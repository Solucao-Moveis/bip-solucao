import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  saveCaminhao,
  saveMotorista,
  normPlaca,
  type Caminhao,
  type Motorista,
} from "@/lib/cadastros";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

const fmt = (v: number | null) => (v === null || v === undefined ? "" : String(v).replace(".", ","));

export function MotoristaDialog({
  open,
  onOpenChange,
  initial,
  nomeSugerido,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: Motorista | null;
  nomeSugerido?: string;
  onSaved: (m: Motorista) => void;
}) {
  const [f, setF] = useState({ nome: "", transportadora: "", telefone: "" });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) return;
    setErr("");
    setF({
      nome: initial?.nome ?? nomeSugerido ?? "",
      transportadora: initial?.transportadora ?? "",
      telefone: initial?.telefone ?? "",
    });
  }, [open, initial, nomeSugerido]);

  const salvar = async () => {
    setErr("");
    setSaving(true);
    try {
      const m = await saveMotorista({ id: initial?.id, ...f });
      onSaved(m);
      onOpenChange(false);
    } catch (e: any) {
      setErr(e?.message ?? "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar motorista" : "Cadastrar motorista"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nome completo *">
            <Input autoFocus value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="ex.: RODRIGO GOMES SOARES" />
          </Field>
          <Field label="Transportadora (opcional)">
            <Input value={f.transportadora} onChange={(e) => setF({ ...f, transportadora: e.target.value })} />
          </Field>
          <Field label="Telefone (opcional)">
            <Input inputMode="tel" value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} placeholder="(00) 00000-0000" />
          </Field>
          {err && <p className="text-sm text-destructive">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={salvar} disabled={saving || !f.nome.trim()}>{saving ? "Salvando..." : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CaminhaoDialog({
  open,
  onOpenChange,
  initial,
  placaSugerida,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: Caminhao | null;
  placaSugerida?: string;
  onSaved: (c: Caminhao) => void;
}) {
  const [f, setF] = useState({ placa: "", comprimento: "", largura: "", altura: "", transportadora: "" });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) return;
    setErr("");
    setF({
      placa: initial?.placa ?? normPlaca(placaSugerida),
      comprimento: fmt(initial?.comprimento_m ?? null),
      largura: fmt(initial?.largura_m ?? null),
      altura: fmt(initial?.altura_m ?? null),
      transportadora: initial?.transportadora ?? "",
    });
  }, [open, initial, placaSugerida]);

  const salvar = async () => {
    setErr("");
    setSaving(true);
    try {
      const c = await saveCaminhao({ id: initial?.id, ...f });
      onSaved(c);
      onOpenChange(false);
    } catch (e: any) {
      setErr(e?.message ?? "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar caminhão" : "Cadastrar caminhão"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Placa *">
            <Input autoFocus value={f.placa} onChange={(e) => setF({ ...f, placa: normPlaca(e.target.value) })} placeholder="ex.: AZR0D70" className="font-mono" />
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Comprimento (m)">
              <Input inputMode="decimal" value={f.comprimento} onChange={(e) => setF({ ...f, comprimento: e.target.value })} placeholder="11,5" />
            </Field>
            <Field label="Largura (m)">
              <Input inputMode="decimal" value={f.largura} onChange={(e) => setF({ ...f, largura: e.target.value })} placeholder="2,5" />
            </Field>
            <Field label="Altura (m)">
              <Input inputMode="decimal" value={f.altura} onChange={(e) => setF({ ...f, altura: e.target.value })} placeholder="opcional" />
            </Field>
          </div>
          <Field label="Transportadora (opcional)">
            <Input value={f.transportadora} onChange={(e) => setF({ ...f, transportadora: e.target.value })} />
          </Field>
          {err && <p className="text-sm text-destructive">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={salvar} disabled={saving || !normPlaca(f.placa)}>{saving ? "Salvando..." : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
