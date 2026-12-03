import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Archive, ArchiveRestore, Pencil, Phone, Plus, Ruler, Search, Trash2, Truck, User, Building2 } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { CaminhaoDialog, MotoristaDialog } from "@/components/cadastros/CadastroDialogs";
import {
  deleteCaminhao,
  deleteMotorista,
  listCaminhoes,
  listMotoristas,
  normNome,
  normPlaca,
  setCaminhaoAtivo,
  setMotoristaAtivo,
  tamanhoCaminhao,
  type Caminhao,
  type Motorista,
} from "@/lib/cadastros";

export const Route = createFileRoute("/motoristas")({
  head: () => ({ meta: [{ title: "Motoristas e Caminhões" }] }),
  component: MotoristasPage,
});

function MotoristasPage() {
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [caminhoes, setCaminhoes] = useState<Caminhao[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [verArquivados, setVerArquivados] = useState(false);

  const [dlgMot, setDlgMot] = useState<{ open: boolean; item: Motorista | null }>({ open: false, item: null });
  const [dlgCam, setDlgCam] = useState<{ open: boolean; item: Caminhao | null }>({ open: false, item: null });

  const load = async () => {
    setErro("");
    try {
      const [m, c] = await Promise.all([listMotoristas(true), listCaminhoes(true)]);
      setMotoristas(m);
      setCaminhoes(c);
    } catch (e: any) {
      setErro(e?.message ?? "Não foi possível carregar o cadastro.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const q = busca.trim().toUpperCase();
  const motFiltrados = useMemo(
    () => motoristas.filter((m) => (verArquivados || m.ativo) && (!q || normNome(m.nome).includes(q) || (m.transportadora ?? "").toUpperCase().includes(q))),
    [motoristas, q, verArquivados],
  );
  const camFiltrados = useMemo(
    () => caminhoes.filter((c) => (verArquivados || c.ativo) && (!q || c.placa.includes(normPlaca(q)) || (c.transportadora ?? "").toUpperCase().includes(q))),
    [caminhoes, q, verArquivados],
  );

  const arquivarMot = async (m: Motorista) => {
    if (m.ativo && !confirm(`Arquivar o motorista ${m.nome}? Ele some da lista de busca, mas os carregamentos antigos continuam com o nome.`)) return;
    await setMotoristaAtivo(m.id, !m.ativo, m.nome);
    load();
  };
  const arquivarCam = async (c: Caminhao) => {
    if (c.ativo && !confirm(`Arquivar o caminhão ${c.placa}? Ele some da lista de busca, mas os carregamentos antigos continuam com a placa.`)) return;
    await setCaminhaoAtivo(c.id, !c.ativo, c.placa);
    load();
  };

  const excluirMot = async (m: Motorista) => {
    if (!confirm(`Excluir o motorista ${m.nome} de vez? Os carregamentos antigos continuam com o nome.`)) return;
    try { await deleteMotorista(m.id, m.nome); } catch (e: any) { alert(e?.message ?? "Não foi possível excluir."); }
    load();
  };
  const excluirCam = async (c: Caminhao) => {
    if (!confirm(`Excluir o caminhão ${c.placa} de vez? Os carregamentos antigos continuam com a placa.`)) return;
    try { await deleteCaminhao(c.id, c.placa); } catch (e: any) { alert(e?.message ?? "Não foi possível excluir."); }
    load();
  };

  return (
    <AppLayout pageTitle="Motoristas e Caminhões">
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold">Motoristas e Caminhões</h1>
          <p className="text-sm text-muted-foreground">
            Cadastro dos motoristas de frete e dos caminhões. Aparecem como sugestão ao criar um carregamento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar nome, placa ou transportadora" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" checked={verArquivados} onChange={(e) => setVerArquivados(e.target.checked)} />
            Mostrar arquivados
          </label>
        </div>

        {erro && <p className="text-sm text-destructive">{erro}</p>}

        <Tabs defaultValue="motoristas">
          <TabsList>
            <TabsTrigger value="motoristas"><User className="h-4 w-4 mr-1.5" />Motoristas ({motoristas.filter((m) => m.ativo).length})</TabsTrigger>
            <TabsTrigger value="caminhoes"><Truck className="h-4 w-4 mr-1.5" />Caminhões ({caminhoes.filter((c) => c.ativo).length})</TabsTrigger>
          </TabsList>

          <TabsContent value="motoristas" className="space-y-3 pt-2">
            <Button onClick={() => setDlgMot({ open: true, item: null })}><Plus className="h-4 w-4 mr-1" />Novo motorista</Button>
            {loading ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : motFiltrados.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum motorista {q ? "encontrado" : "cadastrado"}.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {motFiltrados.map((m) => (
                  <Card key={m.id} className={m.ativo ? "" : "opacity-60"}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold leading-tight">{m.nome}</p>
                        {!m.ativo && <Badge variant="secondary">Arquivado</Badge>}
                      </div>
                      {m.transportadora && <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Building2 className="h-3.5 w-3.5" />{m.transportadora}</p>}
                      {m.telefone && <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Phone className="h-3.5 w-3.5" />{m.telefone}</p>}
                      <div className="flex gap-2 pt-1">
                        <Button variant="outline" size="sm" onClick={() => setDlgMot({ open: true, item: m })}><Pencil className="h-3.5 w-3.5 mr-1" />Editar</Button>
                        <Button variant="ghost" size="sm" onClick={() => arquivarMot(m)}>
                          {m.ativo ? <><Archive className="h-3.5 w-3.5 mr-1" />Arquivar</> : <><ArchiveRestore className="h-3.5 w-3.5 mr-1" />Restaurar</>}
                        </Button>
                        <Button variant="ghost" size="sm" className="ml-auto text-destructive hover:text-destructive" onClick={() => excluirMot(m)}>
                          <Trash2 className="h-3.5 w-3.5 mr-1" />Excluir
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="caminhoes" className="space-y-3 pt-2">
            <Button onClick={() => setDlgCam({ open: true, item: null })}><Plus className="h-4 w-4 mr-1" />Novo caminhão</Button>
            {loading ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : camFiltrados.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum caminhão {q ? "encontrado" : "cadastrado"}.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {camFiltrados.map((c) => (
                  <Card key={c.id} className={c.ativo ? "" : "opacity-60"}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-mono text-lg font-semibold leading-tight">{c.placa}</p>
                        {!c.ativo && <Badge variant="secondary">Arquivado</Badge>}
                      </div>
                      <p className="flex items-center gap-1.5 text-sm">
                        <Ruler className="h-3.5 w-3.5 text-muted-foreground" />
                        {tamanhoCaminhao(c) || <span className="text-muted-foreground">sem medidas</span>}
                        {tamanhoCaminhao(c) && <span className="text-xs text-muted-foreground">(comp. × larg.{c.altura_m ? " × alt." : ""})</span>}
                      </p>
                      {c.transportadora && <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Building2 className="h-3.5 w-3.5" />{c.transportadora}</p>}
                      <div className="flex gap-2 pt-1">
                        <Button variant="outline" size="sm" onClick={() => setDlgCam({ open: true, item: c })}><Pencil className="h-3.5 w-3.5 mr-1" />Editar</Button>
                        <Button variant="ghost" size="sm" onClick={() => arquivarCam(c)}>
                          {c.ativo ? <><Archive className="h-3.5 w-3.5 mr-1" />Arquivar</> : <><ArchiveRestore className="h-3.5 w-3.5 mr-1" />Restaurar</>}
                        </Button>
                        <Button variant="ghost" size="sm" className="ml-auto text-destructive hover:text-destructive" onClick={() => excluirCam(c)}>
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

      <MotoristaDialog open={dlgMot.open} onOpenChange={(o) => setDlgMot((d) => ({ ...d, open: o }))} initial={dlgMot.item} onSaved={() => load()} />
      <CaminhaoDialog open={dlgCam.open} onOpenChange={(o) => setDlgCam((d) => ({ ...d, open: o }))} initial={dlgCam.item} onSaved={() => load()} />
    </AppLayout>
  );
}
