import {
  fresh,
  ledger,
  total,
  historyMonths,
  type Book,
  type Data,
} from "./finance";
import { compare } from "./history";

// Rehearse in memory. This path never writes to an authenticated user's database.
export function rehearseBackup(
  raw: string,
  book: Book,
  data: Data,
  current: string,
) {
  const saved = JSON.parse(raw);
  if (
    saved?.schema !== 2 ||
    !saved.book?.months ||
    !Array.isArray(saved.book.recurring) ||
    !Array.isArray(saved.book.recurring_incomes) ||
    !saved.data?.transactions ||
    !saved.data?.payments
  )
    throw Error("Escolha um backup JSON do Wallete 2.");
  const copy: Data = { ...fresh(), ...saved.data };
  const legacy = compare(saved.book);
  const periods = new Set([
    ...historyMonths(saved.book, copy, current),
    ...historyMonths(book, data, current),
    ...legacy.map((x) => x.m),
  ]);
  for (const d of [data, copy]) {
    for (const p of Object.values(d.payments))
      for (const line of p.history) periods.add(line.date.slice(0, 7));
  }
  function summary(b: Book, d: Data, m: string) {
    const { due, commit, income, consumption } = ledger(b, d, m);
    return JSON.stringify([
      total(due),
      total(commit),
      total(income),
      total(consumption),
      commit
        .map((r) => [r.id, r.paid, r.cat, r.amount, r.cardId || "main"])
        .sort(),
    ]);
  }
  const differences = [...periods].filter(
    (m) => summary(saved.book, copy, m) !== summary(book, data, m),
  );
  const stable = (value: unknown): string =>
    value && typeof value === "object"
      ? JSON.stringify(
          Object.entries(value)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, stable(v)]),
        )
      : JSON.stringify(value);
  return {
    months: periods.size,
    differences,
    exact: stable([saved.book, copy]) === stable([book, data]),
    legacyOk: legacy.every((x) => x.ok),
  };
}
