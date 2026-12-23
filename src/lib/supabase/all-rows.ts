// The API returns at most this many rows per request (max_rows in supabase/config.toml, and the
// hosted default) and does not say when it cut a result off.
export const MAX_ROWS = 1000;

type Page<Row> = PromiseLike<{ data: Row[] | null; error: { message: string } | null }>;

/**
 * Every row of a query that can pass MAX_ROWS, read page by page until a short page comes back.
 * `page` applies `.range(from, to)` to a query whose order is total (end it with the id), or rows
 * could repeat or go missing between pages. Throws on an error rather than return part of the rows.
 */
export async function allRows<Row>(page: (from: number, to: number) => Page<Row>): Promise<Row[]> {
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + MAX_ROWS - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < MAX_ROWS) return rows;
  }
}
