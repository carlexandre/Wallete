import { cardFor, type Data, type Imported, type Kind } from "./finance";
import type { Decision } from "./imports";
import type { Write } from "./store";
import { addPayment } from "./invoicePayments";
export const openItem = (x: Imported) =>
  x.status === "pending" || x.status === "conflict";
export const sourceId = (id: string) => "imp-" + id;
export const label: Record<Imported["status"], string> = {
  pending: "Revisar",
  new: "Nova",
  ignored: "Ignorada",
  linked: "Vinculada",
  payment: "Pagamento",
  conflict: "Conflito",
  reverted: "Desfeita",
};
export function refs({ id, value: v }: Decision): [Kind, string][] {
  const t = sourceId(id),
    result: [Kind, string][] = [["imports", id]];
  if (v.status === "new" || v.status === "reverted" || v.conflict === "new")
    result.push(
      ["transactions", t],
      ["payments", t + "_0"],
      ["overrides", t + "_0"],
    );
  if (v.target && ["payment", "linked"].includes(v.status)) {
    result.push(["payments", v.target], ["overrides", v.target]);
    if (!v.target.startsWith("old_"))
      result.push([
        "transactions",
        v.target.slice(0, v.target.lastIndexOf("_")),
      ]);
  }
  if (v.method === "credit") result.push(["cards", v.origin.split(":")[1]]);
  return result;
}
export function changesFor(decision: Decision, d: Data): Write[] {
  const { id, rev, value: v } = decision,
    prev = d.imports[id],
    t = sourceId(id),
    existing = d.transactions[t];
  const put = (value: Imported): Write => ({ kind: "imports", id, value });
  const conflict = (reason: string): Write[] => [
    put({
      ...(prev || v),
      status: "conflict",
      reason,
      conflict: prev?.conflict || prev?.status || "pending",
    }),
  ];
  if ((prev?.rev || 0) !== rev) {
    if (
      prev &&
      ((prev.status === v.status &&
        prev.target === v.target &&
        prev.cat === v.cat &&
        prev.first === v.first) ||
        v.status === "pending" ||
        prev.status === "conflict")
    )
      return [];
    return conflict(
      "Outro aparelho escolheu " +
        (prev ? label[prev.status] : "outra ação") +
        ". Sua escolha foi " +
        label[v.status] +
        ".",
    );
  }
  if (
    prev?.status === "conflict" &&
    v.status === prev.conflict &&
    v.target === prev.target
  )
    return [put({ ...v, reason: "", conflict: "" })];
  if (
    v.status === "reverted" ||
    (prev?.status === "conflict" &&
      prev.conflict === "new" &&
      v.status !== "new")
  ) {
    if (
      !existing ||
      existing.deleted ||
      (existing.op !== prev?.op &&
        !(prev?.conflict === "new" && existing.rev === 1)) ||
      d.payments[t + "_0"]?.history.length ||
      d.overrides[t + "_0"]
    )
      return conflict("Lançamento alterado ou pago. Revise no extrato.");
    return [
      put({ ...v, conflict: "" }),
      { kind: "transactions", id: t, value: existing, remove: true },
    ];
  }
  if (v.status === "new") {
    if (existing && !existing.deleted)
      return [put({ ...v, target: t + "_0", conflict: "" })];
    const key = v.origin.split(":")[1],
      credit = v.method === "credit";
    return [
      put({ ...v, target: t + "_0" }),
      {
        kind: "transactions",
        id: t,
        value: {
          name: v.name,
          cat: v.cat,
          amount: v.amount,
          method: v.method,
          date: v.date,
          first: v.first,
          count: 1,
          fixed: false,
          due: credit ? cardFor(d, key).due : +v.date.slice(-2),
          ...(credit ? { cardId: key } : { accountId: key }),
        },
      },
    ];
  }
  if (v.status === "linked" || v.status === "payment") {
    const src = d.transactions[v.target.slice(0, v.target.lastIndexOf("_"))];
    if (
      (!v.target.startsWith("old_") &&
        (!src || src.deleted || src.rev !== decision.guard)) ||
      d.overrides[v.target]?.deleted
    )
      return conflict("O lançamento mudou. Confira o extrato.");
    if (v.status === "payment") {
      const pay = d.payments[v.target];
      if ((pay?.rev || 0) !== decision.paymentRev || d.overrides[v.target])
        return conflict("Confira o pagamento na fatura.");
      return [
        put(v),
        {
          kind: "payments",
          id: v.target,
          value: addPayment(pay, {
            amount: v.amount,
            date: v.date,
            groupId: sourceId(id),
          }),
        },
      ];
    }
  }
  return [put(v)];
}
export function applyLocal(d: Data, decision: Decision, op: string) {
  for (const c of changesFor(decision, d))
    Object.assign(d[c.kind], {
      [c.id]: {
        ...c.value,
        op,
        rev: (d[c.kind][c.id]?.rev || 0) + 1,
        deleted: !!c.remove,
      },
    });
}
export function blocks(items: Decision[]) {
  const result: Decision[][] = [];
  let current: Decision[] = [],
    size = 0;
  for (const item of items) {
    const cost = refs(item).length + 2;
    if (
      size + cost > 180 ||
      item.value.status === "payment" ||
      current.at(-1)?.value.status === "payment"
    ) {
      if (current.length) result.push(current);
      current = [];
      size = 0;
    }
    current.push(item);
    size += cost;
  }
  if (current.length) result.push(current);
  return result;
}
