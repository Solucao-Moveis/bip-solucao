import { supabase } from "@/integrations/supabase/client";
import type { Caminhao } from "@/lib/cadastros";

// ============================================================
// Medidas das embalagens (schema 'bip') para a aba Programação.
// 1 linha por produto + tipo de pacote. m³ do pacote = A × L × C.
// ============================================================
const db = () => supabase as any;

/** Altura usada quando o caminhão não tem altura cadastrada (decisão da expedição). */
export const ALTURA_PADRAO_CAMINHAO = 2.9;

export interface Embalagem {
  id: string;
  product_id: string;
  tipo_pacote: string;
  altura_m: number | null;
  largura_m: number | null;
  comprimento_m: number | null;
  und_por_pacote: number;
  ativo: boolean;
  product: { id: string; code: string; name: string };
}

export function temMedida(e: Pick<Embalagem, "altura_m" | "largura_m" | "comprimento_m">): boolean {
  return !!(e.altura_m && e.largura_m && e.comprimento_m);
}

/** m³ de 1 pacote (0 se não tiver medida). */
export function m3Pacote(e: Pick<Embalagem, "altura_m" | "largura_m" | "comprimento_m">): number {
  if (!temMedida(e)) return 0;
  return Number(e.altura_m) * Number(e.largura_m) * Number(e.comprimento_m);
}

/** Volume útil do caminhão (m³); usa altura padrão se não tiver. 0 se faltar comprimento/largura. */
export function capacidadeCaminhao(c: Pick<Caminhao, "comprimento_m" | "largura_m" | "altura_m"> | null | undefined): number {
  if (!c || !c.comprimento_m || !c.largura_m) return 0;
  return Number(c.comprimento_m) * Number(c.largura_m) * Number(c.altura_m || ALTURA_PADRAO_CAMINHAO);
}

export function fmtNum(v: number, casas = 2): string {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export async function listEmbalagens(incluirArquivadas = false): Promise<Embalagem[]> {
  let q = db().from("embalagens").select("*, product:products(id, code, name)");
  if (!incluirArquivadas) q = q.eq("ativo", true);
  const { data, error } = await q;
  if (error) throw error;
  // embed N:1 vem objeto; normaliza por segurança (pode vir array)
  const rows = ((data ?? []) as any[]).map((r) => ({ ...r, product: Array.isArray(r.product) ? r.product[0] : r.product }));
  return (rows.filter((r) => r.product) as Embalagem[]).sort(
    (a, b) => a.product.code.localeCompare(b.product.code) || a.tipo_pacote.localeCompare(b.tipo_pacote),
  );
}

async function log(description: string, entity_id?: string) {
  try {
    const { data } = await supabase.auth.getUser();
    await db().from("audit_log").insert({
      user_id: data.user?.id ?? null,
      user_email: data.user?.email ?? null,
      action: "cadastro",
      entity: "embalagem",
      entity_id: entity_id ?? null,
      description,
    });
  } catch {
    /* best-effort */
  }
}

export async function saveEmbalagem(e: {
  id?: string;
  product_id: string;
  tipo_pacote: string;
  altura_m: number | null;
  largura_m: number | null;
  comprimento_m: number | null;
  und_por_pacote: number;
  codigo?: string;
}): Promise<string> {
  const row = {
    product_id: e.product_id,
    tipo_pacote: e.tipo_pacote.trim().toUpperCase() || "CONJUNTO",
    altura_m: e.altura_m,
    largura_m: e.largura_m,
    comprimento_m: e.comprimento_m,
    und_por_pacote: Math.max(1, Math.round(e.und_por_pacote || 1)),
  };
  const q = e.id ? db().from("embalagens").update(row).eq("id", e.id) : db().from("embalagens").insert(row);
  const { data, error } = await q.select("id").single();
  if (error) {
    if (error.code === "23505") throw new Error(`Esse produto já tem o pacote ${row.tipo_pacote} cadastrado.`);
    throw error;
  }
  const med = temMedida(row) ? `${row.altura_m} × ${row.largura_m} × ${row.comprimento_m} m` : "sem medida";
  await log(`${e.id ? "Editou" : "Cadastrou"} embalagem ${e.codigo ?? ""} ${row.tipo_pacote} (${med}, ${row.und_por_pacote} und)`, data.id);
  return data.id as string;
}

export async function setEmbalagemAtiva(id: string, ativo: boolean, desc: string) {
  const { error } = await db().from("embalagens").update({ ativo }).eq("id", id);
  if (error) throw error;
  await log(`${ativo ? "Restaurou" : "Arquivou"} embalagem ${desc}`, id);
}

export async function deleteEmbalagem(id: string, desc: string) {
  const { error } = await db().from("embalagens").delete().eq("id", id);
  if (error) throw error;
  await log(`Excluiu embalagem ${desc}`, id);
}
