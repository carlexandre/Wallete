import { refs, changesFor } from "./decisions";
import type { Decision } from "./imports";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  type User,
  browserLocalPersistence,
  browserSessionPersistence,
  setPersistence,
  signOut,
} from "firebase/auth";
import {
  collection,
  doc,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  onSnapshot,
  runTransaction,
  setDoc,
  terminate,
  clearIndexedDbPersistence,
  type DocumentData,
} from "firebase/firestore";
import { firebaseConfig } from "./config";
import {
  empty,
  fresh,
  month,
  today,
  move,
  type Book,
  type Data,
  type Kind,
  type Tables,
} from "./finance";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const trusted = () => localStorage.getItem("wallete-private") === "yes";
let database: ReturnType<typeof initializeFirestore> | undefined;
function db() {
  return (database ??= initializeFirestore(
    app,
    trusted()
      ? {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        }
      : {},
  ));
}
async function persistence(keep: boolean) {
  await setPersistence(
    auth,
    keep ? browserLocalPersistence : browserSessionPersistence,
  );
  localStorage.setItem("wallete-private", keep ? "yes" : "no");
}
const legacyDomain = "@wallete.local";
export function needsVerification(user: User) {
  return (
    !user.emailVerified && !user.email?.toLowerCase().endsWith(legacyDomain)
  );
}
export async function login(name: string, password: string, keep: boolean) {
  await persistence(keep);
  const id = name.trim().toLowerCase();
  await signInWithEmailAndPassword(
    auth,
    id.includes("@") ? id : id.replace(/\s+/g, "") + legacyDomain,
    password,
  );
}
export async function sendConfirmation(user: User) {
  auth.languageCode = "pt-BR";
  await sendEmailVerification(user);
}
export async function registerAccount(fd: FormData) {
  const email = String(fd.get("email")).trim().toLowerCase();
  const name = String(fd.get("fullName")).trim();
  const handle = String(fd.get("handle")).trim().toLowerCase();
  if (
    !name ||
    email.endsWith(legacyDomain) ||
    !/^[a-z0-9_.]{3,24}$/.test(handle)
  )
    throw Error("Confira o nome, o usuário e o e-mail.");
  await persistence(fd.has("trust"));
  const { user } = await createUserWithEmailAndPassword(
    auth,
    email,
    String(fd.get("pass")),
  );
  await updateProfile(user, { displayName: name + " · @" + handle });
  await sendConfirmation(user);
}
export async function logout() {
  if (database) {
    await terminate(database);
    if (trusted()) await clearIndexedDbPersistence(database);
  }
  await signOut(auth);
  localStorage.removeItem("wallete-private");
  location.replace("/");
}
export type State = {
  book: Book;
  data: Data;
  cached: boolean;
  pending: number;
  name: string;
};
export type Write = {
  [K in Kind]: { kind: K; id: string; value: Tables[K]; remove?: boolean };
}[Kind];
const path = (uid: string) => "artifacts/wallete-default/users/" + uid;
export function subscribe(
  uid: string,
  show: (s: State) => void,
  fail: (e: string) => void,
) {
  const book = empty(),
    data = fresh();
  const ready = new Set<string>(),
    remote = new Set<string>(),
    pending = new Map<string, number>();
  const legacy = ["months", "recurring", "recurring_incomes", "profile"];
  const keys = [...legacy, ...Object.keys(data)];
  let name = "";
  return keys.map((k) =>
    onSnapshot(
      collection(
        db(),
        path(uid) + (legacy.includes(k) ? "/" : "/versions/v2/") + k,
      ),
      { includeMetadataChanges: true },
      (snap) => {
        if (
          snap.metadata.fromCache &&
          !snap.size &&
          !ready.has(k) &&
          navigator.onLine &&
          !trusted()
        )
          return;
        const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        const dict = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
        if (k === "months") book.months = dict;
        else if (k === "recurring" || k === "recurring_incomes")
          book[k] = list as Book["recurring"];
        else if (k === "profile") name = dict.info?.name || "";
        else Object.assign(data, { [k]: dict });
        ready.add(k);
        if (snap.metadata.fromCache) remote.delete(k);
        else remote.add(k);
        pending.set(
          k,
          snap.docs.filter((x) => x.metadata.hasPendingWrites).length,
        );
        if (ready.size === keys.length)
          show({
            book: { ...book },
            data: { ...data },
            name: name || auth.currentUser?.displayName || "",
            cached: remote.size !== keys.length,
            pending: [...pending.values()].reduce((a, b) => a + b, 0),
          });
      },
      () =>
        fail(
          "Não foi possível carregar todos os dados. Verifique o acesso ao Firebase e recarregue.",
        ),
    ),
  );
}
export async function write(
  uid: string,
  d: Data,
  changes: Write[],
  background: (msg: string) => void,
) {
  if (auth.currentUser?.uid !== uid)
    throw Error("A sessão mudou. Entre novamente.");
  if (!changes.length || changes.length > 450)
    throw Error("Selecione de 1 a 450 itens por vez.");
  const op = crypto.randomUUID();
  const list = changes.map(({ kind, id, value, remove }) => {
    const ref = doc(db(), path(uid) + "/versions/v2/" + kind + "/" + id);
    const old = d[kind][id];
    const next: DocumentData = {
      ...value,
      op,
      rev: (old?.rev || 0) + 1,
      deleted: !!remove,
    };
    return { ref, old, next, kind };
  });
  if (list.length === 1 && list[0].kind === "transactions" && !list[0].old) {
    if (!navigator.onLine && !trusted())
      throw Error("Conecte-se ou entre com o modo offline ativado.");
    const request = setDoc(list[0].ref, list[0].next);
    if (trusted()) {
      // Wait for a local Firestore snapshot. A network acknowledgement can take hours offline.
      const local = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          stop();
          reject(
            Error(
              "Não foi possível verificar a gravação local. Confira o extrato antes de repetir.",
            ),
          );
        }, 12000);
        const stop = onSnapshot(
          list[0].ref,
          (snap) => {
            if (snap.data()?.op === op) {
              clearTimeout(timeout);
              stop();
              resolve();
            }
          },
          (e) => {
            clearTimeout(timeout);
            reject(e);
          },
        );
      });
      await Promise.race([local, request]);
      request.catch(() =>
        background(
          "Falha ao sincronizar a compra. Confira o extrato antes de repetir.",
        ),
      );
      return;
    }
    await request;
    return;
  }
  if (!navigator.onLine)
    throw Error("Reconecte-se para confirmar esta alteração.");
  await runTransaction(db(), async (tx) => {
    // Lock the source revisions along with each changed payment.
    const guards = new Map<string, number>();
    for (const c of changes) {
      if (c.kind === "payments" || c.kind === "overrides") {
        const source = c.id.slice(0, c.id.lastIndexOf("_"));
        if (!c.id.startsWith("old_"))
          guards.set(
            "transactions/" + source,
            d.transactions[source]?.rev || 0,
          );
        if (c.kind === "payments")
          guards.set("overrides/" + c.id, d.overrides[c.id]?.rev || 0);
        else guards.set("payments/" + c.id, d.payments[c.id]?.rev || 0);
      }
    }
    const docs = await Promise.all(list.map((x) => tx.get(x.ref)));
    await Promise.all(
      [...guards].map(async ([p, rev]) => {
        const current = await tx.get(
          doc(db(), path(uid) + "/versions/v2/" + p),
        );
        if ((current.data()?.rev || 0) !== rev)
          throw Error(
            "O lançamento mudou. Confira a fatura e tente novamente.",
          );
      }),
    );
    list.forEach(({ ref, old, next }, i) => {
      const rev = docs[i].data()?.rev ?? 0;
      if (rev !== (old?.rev || 0))
        throw Error(
          "O registro mudou em outro dispositivo. Confira os valores e tente de novo.",
        );
      tx.set(ref, next);
    });
  });
}
export async function sendBlock(uid: string, items: Decision[], op: string) {
  if (!uid || uid !== auth.currentUser?.uid) throw Error("A sessão mudou.");
  const base = path(uid) + "/versions/v2/";
  const paths = new Set(
    items.flatMap((i) => refs(i).map(([kind, id]) => kind + "/" + id)),
  );
  await runTransaction(db(), async (tx) => {
    const d = fresh();
    await Promise.all(
      [...paths].map(async (p) => {
        const snap = await tx.get(doc(db(), base + p));
        if (snap.exists())
          Object.assign(d[p.split("/")[0] as Kind], { [snap.id]: snap.data() });
      }),
    );
    if (uid !== auth.currentUser?.uid) throw Error("A sessão mudou.");
    for (const item of items) {
      for (const c of changesFor(item, d)) {
        const old = d[c.kind][c.id];
        tx.set(doc(db(), base + c.kind + "/" + c.id), {
          ...c.value,
          rev: (old?.rev || 0) + 1,
          op,
          deleted: !!c.remove,
        });
      }
    }
  });
}
export function demo(): State {
  const data = fresh(),
    m = month(today());
  data.cards.main = {
    name: "Meu cartão",
    close: 18,
    due: 25,
    dueNext: false,
    limit: 600000,
    rev: 1,
    op: "demo",
  };
  const rows = [
    ["Salário", 590000, "salary", "income"],
    ["Aluguel", 125000, "home", "bill"],
    ["Mercado São Luiz", 18650, "food", "credit"],
    ["Uber", 2490, "transport", "debit"],
    ["Café do Parque", 4800, "food", "pix"],
    ["Cinema", 4200, "leisure", "pix"],
    ["Academia", 10500, "sport", "credit"],
    ["Netflix", 3990, "subscriptions", "credit"],
  ] as const;
  rows.forEach(([name, amount, cat, method], i) => {
    const first = move(m, -3);
    data.transactions["demo" + i] = {
      rev: 1,
      op: "demo",
      name,
      amount,
      cat,
      method,
      first,
      date: first + "-0" + (i + 1),
      due: method === "credit" ? 25 : 5,
      count: 1,
      fixed: true,
    };
  });
  data.transactions.phone = {
    name: "Fone de ouvido",
    cat: "shopping",
    amount: 36000,
    method: "credit",
    first: move(m, -1),
    date: move(m, -2) + "-24",
    due: 25,
    count: 3,
    fixed: false,
    rev: 1,
    op: "demo",
  };
  data.budgets[m + "_all"] = { amount: 350000, op: "demo", rev: 1 };
  data.budgets[m + "_food"] = { amount: 50000, op: "demo", rev: 1 };
  return {
    data,
    book: empty(),
    cached: false,
    pending: 0,
    name: "Demonstração",
  };
}
