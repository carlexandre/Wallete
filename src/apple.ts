import { cents, suggest, type Data } from "./finance";

// O Atalhos codifica o texto inteiro "valor;loja" uma só vez.
// O fragmento é entrada externa. Nunca determina conta, categoria ou gravação.
export function applePurchase(hash: string) {
  const empty = { amount: 0, name: "" };
  if (!hash || hash.length > 4096) return empty;
  let text: string;
  try {
    text = decodeURIComponent(hash.replace(/^#/, ""));
  } catch {
    return empty;
  }
  const separator = text.indexOf(";");
  if (separator < 0) return empty;
  const merchant = text
    .slice(separator + 1)
    .replace(/\s+/g, " ")
    .trim();
  const name =
    merchant.length <= 120 &&
    !/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(merchant)
      ? merchant
      : "";
  const price = text
    .slice(0, separator)
    .trim()
    .replace(/^(R\$|BRL)\s*|\s*BRL$/gi, "");
  // Não converter moeda estrangeira, estorno ou número ambíguo em despesa.
  const normalized = /^\d{1,3}(,\d{3})+\.\d{2}$/.test(price)
    ? price.replace(/,/g, "")
    : price;
  if (
    !/^(?:\d{1,10}([.,]\d{1,2})?|\d{1,3}(\.\d{3}){1,3},\d{2})$/.test(normalized)
  )
    return { name, amount: 0 };
  try {
    return { name, amount: cents(normalized) };
  } catch {
    return { name, amount: 0 };
  }
}

export function previousPurchase(name: string, data: Data) {
  return Object.values(data.transactions)
    .filter(
      (t) =>
        !t.deleted &&
        (t.method === "credit" || t.method === "debit") &&
        t.name.trim().toLowerCase() === name.trim().toLowerCase(),
    )
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

export function appleDefaults(name: string, data: Data) {
  const last = previousPurchase(name, data);
  return {
    method: last?.method ?? "credit",
    cat: last?.cat ?? (name ? suggest(name, data) : "unknown"),
  };
}
