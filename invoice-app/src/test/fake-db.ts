/**
 * A stand-in for the Drizzle database in router tests: returns the given rows by
 * table and keeps what is written. It does not read WHERE clauses, so give it
 * only the rows the procedure may see; conditions in SQL are checked on a real
 * database by scripts/zatca-flow-check.ts.
 */
import { getTableName, is } from 'drizzle-orm'
import { Column, SQL } from 'drizzle-orm'
import type { Table } from 'drizzle-orm'

type Row = Record<string, unknown>

export function fakeDb(tables: Record<string, Row[]>) {
  const rowsOf = (t: Table) => (tables[getTableName(t)] ??= [])
  const plain = (v: Row) => Object.fromEntries(Object.entries(v).filter(([, x]) => !is(x, SQL)))
  const query = (run: () => Row[]) => {
    const q: Record<string, unknown> = {}
    for (const m of ['innerJoin', 'leftJoin', 'where', 'orderBy', 'limit', 'groupBy']) q[m] = () => q
    q.returning = () => q
    q.then = (ok: (r: Row[]) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, no)
    return q
  }
  return {
    select: (fields?: Row) => ({
      from: (t: Table) =>
        query(() =>
          rowsOf(t).map((r) =>
            fields ? Object.fromEntries(Object.entries(fields).map(([k, c]) => [k, is(c, Column) ? r[k] : undefined])) : { ...r },
          ),
        ),
    }),
    insert: (t: Table) => ({
      values: (v: Row | Row[]) => {
        const added = Array.isArray(v) ? v : [v]
        rowsOf(t).push(...added)
        return query(() => added)
      },
    }),
    update: (t: Table) => ({
      set: (v: Row) =>
        query(() => {
          for (const r of rowsOf(t)) Object.assign(r, plain(v))
          return rowsOf(t)
        }),
    }),
    batch: (qs: Array<PromiseLike<unknown>>) => Promise.all(qs),
  }
}
