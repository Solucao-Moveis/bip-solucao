import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Plus, Ruler } from "lucide-react";
import { CaminhaoDialog, MotoristaDialog } from "@/components/cadastros/CadastroDialogs";
import {
  listCaminhoes,
  listMotoristas,
  normNome,
  normPlaca,
  tamanhoCaminhao,
  type Caminhao,
  type Motorista,
} from "@/lib/cadastros";

// Campo de texto com sugestões do cadastro. Continua aceitando texto livre
// (nada trava se o cadastro estiver fora do ar), mas oferece "Cadastrar" quando não acha.

interface Opt { value: string; label: string; sub?: string; }

function SearchInput({
  id, value, onChange, options, placeholder, required, mono, normalize,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  options: Opt[];
  placeholder?: string;
  required?: boolean;
  mono?: boolean;
  normalize: (s: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const q = normalize(value);
  const filtered = useMemo(
    () => options.filter((o) => !q || normalize(o.value).includes(q) || normalize(o.sub ?? "").includes(q)).slice(0, 8),
    [options, q, normalize],
  );
  const exact = options.some((o) => normalize(o.value) === q);
  const show = open && filtered.length > 0 && !(exact && filtered.length === 1);

  return (
    <div className="relative">
      <Input
        id={id}
        autoComplete="off"
        required={required}
        placeholder={placeholder}
        className={mono ? "font-mono" : undefined}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {show && (
        <div className="absolute z-50 mt-1 w-full max-h-64 overflow-auto rounded-md border bg-popover text-popover-foreground shadow-md">
          {filtered.map((o) => (
            <button
              key={o.value}
              type="button"
              className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-accent"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onChange(o.value); setOpen(false); }}
            >
              <span className={mono ? "font-mono font-medium" : "font-medium"}>{o.label}</span>
              {o.sub && <span className="text-xs text-muted-foreground">{o.sub}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CadastrarHint({ text, onClick }: { text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline">
      <Plus className="h-3 w-3" /> {text}
    </button>
  );
}

export function MotoristaPicker({
  id, value, onChange, required, placeholder = "Nome do motorista",
}: { id?: string; value: string; onChange: (v: string) => void; required?: boolean; placeholder?: string }) {
  const [list, setList] = useState<Motorista[]>([]);
  const [dlg, setDlg] = useState(false);
  useEffect(() => { listMotoristas().then(setList).catch(() => setList([])); }, []);

  const opts = useMemo<Opt[]>(
    () => list.map((m) => ({ value: m.nome, label: m.nome, sub: [m.transportadora, m.telefone].filter(Boolean).join(" · ") || undefined })),
    [list],
  );
  const known = list.some((m) => normNome(m.nome) === normNome(value));

  return (
    <div>
      <SearchInput id={id} value={value} onChange={onChange} options={opts} placeholder={placeholder} required={required} normalize={normNome} />
      {value.trim() && !known && <CadastrarHint text="Motorista não cadastrado. Cadastrar" onClick={() => setDlg(true)} />}
      <MotoristaDialog
        open={dlg}
        onOpenChange={setDlg}
        nomeSugerido={value}
        onSaved={(m) => { setList((l) => [...l, m].sort((a, b) => a.nome.localeCompare(b.nome))); onChange(m.nome); }}
      />
    </div>
  );
}

export function PlacaPicker({
  id, value, onChange, required, placeholder = "Ex: ABC1D23",
}: { id?: string; value: string; onChange: (v: string) => void; required?: boolean; placeholder?: string }) {
  const [list, setList] = useState<Caminhao[]>([]);
  const [dlg, setDlg] = useState(false);
  useEffect(() => { listCaminhoes().then(setList).catch(() => setList([])); }, []);

  const opts = useMemo<Opt[]>(
    () => list.map((c) => ({
      value: c.placa,
      label: c.placa,
      sub: [tamanhoCaminhao(c), c.transportadora].filter(Boolean).join(" · ") || undefined,
    })),
    [list],
  );
  const match = list.find((c) => c.placa === normPlaca(value));
  const tam = tamanhoCaminhao(match);

  return (
    <div>
      <SearchInput id={id} value={value} onChange={onChange} options={opts} placeholder={placeholder} required={required} mono normalize={normPlaca} />
      {match && tam && (
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Ruler className="h-3 w-3" /> Caminhão {tam}
        </p>
      )}
      {normPlaca(value) && !match && <CadastrarHint text="Placa não cadastrada. Cadastrar caminhão" onClick={() => setDlg(true)} />}
      <CaminhaoDialog
        open={dlg}
        onOpenChange={setDlg}
        placaSugerida={value}
        onSaved={(c) => { setList((l) => [...l, c].sort((a, b) => a.placa.localeCompare(b.placa))); onChange(c.placa); }}
      />
    </div>
  );
}
