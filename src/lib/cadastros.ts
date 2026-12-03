import { supabase } from "@/integrations/supabase/client";

// ============================================================
// Cadastro de Motoristas e Caminhões (schema 'bip').
// Os carregamentos continuam guardando o TEXTO do motorista e da placa;
// este cadastro alimenta a busca nos formulários e o tamanho do caminhão no PDF.
// ============================================================
const db = () => supabase as any;

export interface Motorista {
  id: string;
  nome: string;
  transportadora: string | null;
  telefone: string | null;
  ativo: boolean;
}

export interface Caminhao {
  id: string;
  placa: string;
  comprimento_m: number | null;
  largura_m: number | null;
  altura_m: number | null;
  transportadora: string | null;
  ativo: boolean;
}

/** Placa sempre maiúscula, sem espaço nem traço (AZR-0D70 -> AZR0D70). */
export function normPlaca(p: string | null | undefined): string {
  return (p ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function normNome(n: string | null | undefined): string {
  return (n ?? "").trim().replace(/\s+/g, " ").toUpperCase();
}

/** "11,5" ou "11.5" -> 11.5; vazio -> null */
export function parseMetro(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(/m$/i, "").trim().replace(",", ".");
  if (!s) return null;
  const x = Number(s);
  return Number.isFinite(x) && x > 0 ? x : null;
}

function fmtM(v: number | null): string {
  if (v === null || v === undefined) return "";
  return String(Number(v)).replace(".", ",");
}

/** "11,5 × 2,5 m" (inclui altura se houver). Vazio se não tiver medida. */
export function tamanhoCaminhao(c: Pick<Caminhao, "comprimento_m" | "largura_m" | "altura_m"> | null | undefined): string {
  if (!c) return "";
  const parts = [c.comprimento_m, c.largura_m, c.altura_m].filter((x) => x !== null && x !== undefined) as number[];
  if (parts.length === 0) return "";
  return `${parts.map(fmtM).join(" × ")} m`;
}

async function log(description: string, entity: string, entity_id?: string) {
  try {
    const { data } = await supabase.auth.getUser();
    await db().from("audit_log").insert({
      user_id: data.user?.id ?? null,
      user_email: data.user?.email ?? null,
      action: "cadastro",
      entity,
      entity_id: entity_id ?? null,
      description,
    });
  } catch {
    /* auditoria é best-effort */
  }
}

// ---------------- Motoristas ----------------
export async function listMotoristas(incluirArquivados = false): Promise<Motorista[]> {
  let q = db().from("motoristas").select("*").order("nome");
  if (!incluirArquivados) q = q.eq("ativo", true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Motorista[];
}

export async function saveMotorista(m: { id?: string; nome: string; transportadora?: string; telefone?: string }): Promise<Motorista> {
  const row = {
    nome: normNome(m.nome),
    transportadora: m.transportadora?.trim() || null,
    telefone: m.telefone?.trim() || null,
  };
  if (!row.nome) throw new Error("Informe o nome do motorista.");
  const q = m.id ? db().from("motoristas").update(row).eq("id", m.id) : db().from("motoristas").insert(row);
  const { data, error } = await q.select("*").single();
  if (error) {
    if (error.code === "23505") throw new Error(`O motorista ${row.nome} já está cadastrado.`);
    throw error;
  }
  await log(`${m.id ? "Editou" : "Cadastrou"} motorista ${row.nome}`, "motorista", data.id);
  return data as Motorista;
}

export async function setMotoristaAtivo(id: string, ativo: boolean, nome: string) {
  const { error } = await db().from("motoristas").update({ ativo }).eq("id", id);
  if (error) throw error;
  await log(`${ativo ? "Restaurou" : "Arquivou"} motorista ${nome}`, "motorista", id);
}

/** Exclui de vez. Carregamentos antigos guardam o nome como texto, então não são afetados. */
export async function deleteMotorista(id: string, nome: string) {
  const { error } = await db().from("motoristas").delete().eq("id", id);
  if (error) throw error;
  await log(`Excluiu motorista ${nome}`, "motorista", id);
}

// ---------------- Caminhões ----------------
export async function listCaminhoes(incluirArquivados = false): Promise<Caminhao[]> {
  let q = db().from("caminhoes").select("*").order("placa");
  if (!incluirArquivados) q = q.eq("ativo", true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Caminhao[];
}

export async function saveCaminhao(c: {
  id?: string;
  placa: string;
  comprimento?: string;
  largura?: string;
  altura?: string;
  transportadora?: string;
}): Promise<Caminhao> {
  const row = {
    placa: normPlaca(c.placa),
    comprimento_m: parseMetro(c.comprimento),
    largura_m: parseMetro(c.largura),
    altura_m: parseMetro(c.altura),
    transportadora: c.transportadora?.trim() || null,
  };
  if (!row.placa) throw new Error("Informe a placa do caminhão.");
  const q = c.id ? db().from("caminhoes").update(row).eq("id", c.id) : db().from("caminhoes").insert(row);
  const { data, error } = await q.select("*").single();
  if (error) {
    if (error.code === "23505") throw new Error(`A placa ${row.placa} já está cadastrada.`);
    throw error;
  }
  await log(`${c.id ? "Editou" : "Cadastrou"} caminhão ${row.placa} (${tamanhoCaminhao(data) || "sem medidas"})`, "caminhao", data.id);
  return data as Caminhao;
}

export async function setCaminhaoAtivo(id: string, ativo: boolean, placa: string) {
  const { error } = await db().from("caminhoes").update({ ativo }).eq("id", id);
  if (error) throw error;
  await log(`${ativo ? "Restaurou" : "Arquivou"} caminhão ${placa}`, "caminhao", id);
}

/** Exclui de vez. Carregamentos antigos guardam a placa como texto (o PDF só perde o tamanho). */
export async function deleteCaminhao(id: string, placa: string) {
  const { error } = await db().from("caminhoes").delete().eq("id", id);
  if (error) throw error;
  await log(`Excluiu caminhão ${placa}`, "caminhao", id);
}

/** Busca o caminhão pela placa (inclusive arquivado, pra PDF de carga antiga). */
export async function getCaminhaoByPlaca(placa: string | null | undefined): Promise<Caminhao | null> {
  const p = normPlaca(placa);
  if (!p) return null;
  try {
    const { data } = await db().from("caminhoes").select("*").eq("placa", p).maybeSingle();
    return (data as Caminhao) ?? null;
  } catch {
    return null;
  }
}
