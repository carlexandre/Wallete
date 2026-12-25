import {
  diff,
  legacy,
  total,
  move,
  month,
  today,
  type Book,
  type Legacy,
} from "./finance";
// Independent reference for V1's parent + child sum.
function original(rows: Legacy[], m: string, recurring: boolean) {
  let amount = 0;
  const inRange = (x: Legacy) =>
    !!x.startMonth &&
    diff(m, x.startMonth) >= 0 &&
    diff(m, x.startMonth) < Number(x.installmentsCount);
  for (const x of rows) {
    if (
      recurring &&
      ((x.startMonth || "") > m ||
        x.exceptions?.includes(m) ||
        (x.stoppedAt && x.stoppedAt < m))
    )
      continue;
    if (
      recurring &&
      x.frequency !== "fixed" &&
      !(x.frequency === "installments" && inRange(x))
    )
      continue;
    amount += x.value || 0;
    for (const y of x.subItems || []) {
      if (recurring && y.frequency === "once" && m !== y.startMonth) continue;
      if (recurring && y.frequency === "installments" && !inRange(y)) continue;
      amount += y.value || 0;
    }
  }
  return amount;
}
export function compare(book: Book) {
  const months = new Set(Object.keys(book.months));
  const current = month(today());
  for (const s of [...book.recurring, ...book.recurring_incomes]) {
    if (!s.startMonth || !/^\d{4}-\d{2}$/.test(s.startMonth)) continue;
    const length =
      s.frequency === "installments"
        ? Number(s.installmentsCount)
        : Math.max(12, diff(current, s.startMonth) + 12);
    for (let i = 0; i <= Math.min(length, 1200); i++) {
      const m = move(s.startMonth, i);
      months.add(m);
      if (s.stoppedAt && s.stoppedAt < m) break;
    }
  }
  return [...months].sort().map((m) => {
    const rows = legacy(book, m);
    const before = (income: boolean) =>
      Math.round(
        100 *
          (original(
            book.months[m]?.[income ? "incomes" : "expenses"] || [],
            m,
            false,
          ) +
            original(
              income ? book.recurring_incomes : book.recurring,
              m,
              true,
            )),
      );
    const after = (income: boolean) =>
      total(rows.filter((r) => (r.method === "income") === income));
    const ok =
      before(true) === after(true) &&
      before(false) === after(false) &&
      new Set(rows.map((r) => r.id)).size === rows.length;
    return { m, ok, income: after(true), expense: after(false) };
  });
}
