import {
  allocateInvoice,
  type Data,
  type Pay,
  type Row,
  type Tables,
} from "./finance";
import type { Write } from "./store";

type RecordData = Data["payments"][string];
type Part = { id: string; index: number; amount: number; rev: number };
export type InvoicePayment = {
  key: string;
  groupId?: string;
  date: string;
  amount: number;
  parts: Part[];
};

// Antes dos identificadores por pagamento, só a última operação de cada
// compra tinha um UUID comum. Nunca inferir um grupo apenas pela data.
function legacyTag(doc?: RecordData) {
  if (!doc) return;
  if (doc.legacyIndex !== undefined && doc.legacyGroup)
    return { legacyIndex: doc.legacyIndex, legacyGroup: doc.legacyGroup };
  if (
    doc.editIndex === undefined &&
    doc.history.length &&
    !doc.history.at(-1)?.groupId &&
    /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(doc.op)
  )
    return { legacyIndex: doc.history.length - 1, legacyGroup: doc.op };
}

export function addPayment(
  doc: RecordData | undefined,
  part: Pay,
): Tables["payments"] {
  return { ...legacyTag(doc), history: [...(doc?.history || []), part] };
}

export function invoicePayments(rows: Row[], data: Data) {
  const groups = new Map<string, InvoicePayment>();
  for (const row of rows) {
    const doc = data.payments[row.id];
    if (!doc) continue;
    const tag = legacyTag(doc);
    doc.history.forEach((p, index) => {
      const groupId =
        p.groupId ?? (tag?.legacyIndex === index ? tag.legacyGroup : undefined);
      const key = groupId
        ? groupId + ":" + p.date
        : "old:" + row.id + ":" + index;
      const group: InvoicePayment = groups.get(key) ?? {
        key,
        groupId,
        date: p.date,
        amount: 0,
        parts: [],
      };
      group.parts.push({ id: row.id, index, amount: p.amount, rev: doc.rev });
      group.amount += p.amount;
      groups.set(key, group);
    });
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function revisePayment(
  rows: Row[],
  data: Data,
  original: InvoicePayment,
  next: Pay | null,
): Write[] {
  const current = invoicePayments(rows, data).find(
    (p) => p.key === original.key,
  );
  if (
    !current ||
    JSON.stringify(current.parts) !== JSON.stringify(original.parts)
  )
    throw Error("O histórico mudou. Reabra o pagamento e confira os valores.");
  const previous = new Map(original.parts.map((p) => [p.id, p]));
  const amounts = new Map<string, number>();
  if (next) {
    if (!Number.isSafeInteger(next.amount) || next.amount <= 0)
      throw Error("Informe um valor maior que zero.");
    // Preservar a seleção manual. Reduções liberam as compras mais recentes.
    let left = next.amount;
    for (const row of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
      const keep = Math.min(left, previous.get(row.id)?.amount || 0);
      if (keep) amounts.set(row.id, keep);
      left -= keep;
    }
    if (left) {
      for (const [id, amount] of allocateInvoice(rows, left))
        amounts.set(id, (amounts.get(id) || 0) + amount);
    }
  }
  const groupId = original.groupId || crypto.randomUUID();
  const changes: Write[] = [];
  for (const id of new Set([...previous.keys(), ...amounts.keys()])) {
    const doc = data.payments[id];
    const part = previous.get(id);
    const amount = amounts.get(id);
    const replacement =
      next && amount ? { groupId, amount, date: next.date } : null;
    if (!part) {
      if (replacement)
        changes.push({
          kind: "payments",
          id,
          value: addPayment(doc, replacement),
        });
      continue;
    }
    const history = doc.history.slice();
    history.splice(part.index, 1, ...(replacement ? [replacement] : []));
    const tag = legacyTag(doc);
    if (tag && !replacement && tag.legacyIndex > part.index) tag.legacyIndex--;
    changes.push({
      kind: "payments",
      id,
      value: {
        history,
        editIndex: part.index,
        ...(legacyTag(doc)?.legacyIndex !== part.index ? tag : {}),
      },
    });
  }
  return changes;
}
