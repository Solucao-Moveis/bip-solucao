// Busca linhas filtradas por uma lista de ids, em lotes e com paginação.
//
// Um único .in("order_id", todosOsIds) põe todos os ids na URL: passando de ~205
// pedidos o servidor recusa com 414 (URI too long). Em lotes, a URL fica curta para
// sempre. A paginação cobre o limite de linhas por resposta do PostgREST.
const IDS_PER_BATCH = 50;

interface PageResult {
  data: unknown[] | null;
  error: unknown;
  count: number | null;
}

/**
 * `page` deve montar a consulta com { count: "exact" }, uma ordenação estável
 * (desempate por id) e .range(from, to).
 */
export async function fetchByIds<T>(
  ids: string[],
  page: (batchIds: string[], from: number, to: number) => PromiseLike<PageResult>
): Promise<T[]> {
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += IDS_PER_BATCH) batches.push(ids.slice(i, i + IDS_PER_BATCH));

  const results = await Promise.all(
    batches.map(async (batch) => {
      const rows: T[] = [];
      for (;;) {
        const { data, error, count } = await page(batch, rows.length, rows.length + 99999);
        if (error) throw error;
        const got = (data ?? []) as T[];
        rows.push(...got);
        if (got.length === 0 || rows.length >= (count ?? 0)) return rows;
      }
    })
  );
  return results.flat();
}
