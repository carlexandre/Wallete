// firebase emulators:exec --project demo-wallete --only firestore "node scripts/rules.test.mjs"
import { readFile } from "node:fs/promises";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  collection,
  runTransaction,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  serverTimestamp,
  setLogLevel,
} from "firebase/firestore";

if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) {
  throw new Error("Use o emulador local do Firestore.");
}
setLogLevel("error");
const env = await initializeTestEnvironment({
  projectId: "demo-wallete",
  firestore: {
    rules: await readFile(
      new URL("../firestore.rules", import.meta.url),
      "utf8",
    ),
  },
});
const user = env.authenticatedContext("ana").firestore();
const others = [
  env.authenticatedContext("bia").firestore(),
  env.unauthenticatedContext().firestore(),
];
const base = "artifacts/wallete-default/users/ana/";
const version = base + "versions/v2/";
const payment = { date: "2026-12-20", amount: 100 };
const data = {
  transactions: {
    name: "Mercado",
    amount: 350,
    cat: "food",
    date: "2026-12-20",
    method: "credit",
    first: "2027-01",
    due: 25,
    fixed: false,
    count: 1,
  },
  payments: { history: [payment] },
  cards: { name: "Nubank", due: 25, close: 18, limit: 8000 },
  overrides: { base: "2026-12", cat: "food" },
  budgets: { amount: 4000 },
  categories: { name: "Casa" },
  accounts: { name: "Conta pessoal" },
  imports: {
    batch: "76479332-1c85-4bfc-a67e-5a91079a86a8",
    origin: "card:main",
    name: "Café",
    date: "2026-12-21",
    amount: 1100,
    status: "pending",
    target: "",
    reason: "",
    method: "credit",
    cat: "food",
    first: "2026-12",
  },
};
const row = { rev: 1, op: "first", ...data.transactions };
try {
  await env.clearFirestore();
  const card = doc(user, version + "cards/cycle");
  const legacyCard = { rev: 1, op: "create", ...data.cards };
  const closing = doc(user, version + "cards/closing");
  for (const keepClosingMonth of [null, 0, "true"]) {
    await assertFails(setDoc(closing, { ...legacyCard, keepClosingMonth }));
  }
  await assertSucceeds(
    setDoc(closing, { ...legacyCard, dueNext: true, keepClosingMonth: false }),
  );
  const change = { rev: 2, op: "closing" };
  await assertFails(updateDoc(closing, { ...change, keepClosingMonth: "no" }));
  await assertSucceeds(
    updateDoc(closing, { ...change, keepClosingMonth: true }),
  );
  for (const dueNext of [null, 0, "true"]) {
    await assertFails(setDoc(card, { ...legacyCard, dueNext }));
  }
  await assertSucceeds(setDoc(card, { ...legacyCard, dueNext: true }));
  await assertFails(updateDoc(card, { rev: 2, op: "cycle", dueNext: "false" }));
  await assertSucceeds(
    updateDoc(card, { rev: 2, op: "cycle", dueNext: false }),
  );
  await assertSucceeds(
    updateDoc(card, { rev: 3, op: "legacy", dueNext: deleteField() }),
  );
  for (const kind of ["cards", "transactions", "overrides"]) {
    const ref = doc(user, version + kind + "/assigned");
    const original = {
      ...data[kind],
      rev: 1,
      op: "create",
      accountId: "bank-1",
    };
    if (kind !== "cards") original.cardId = "other_card";
    const fields = kind === "cards" ? ["accountId"] : ["accountId", "cardId"];
    for (const field of fields) {
      for (const value of [null, "", "a".repeat(101), "other/users", 3]) {
        await assertFails(setDoc(ref, { ...original, [field]: value }));
      }
    }
    await assertSucceeds(setDoc(ref, original));
    for (const field of fields) {
      await assertFails(updateDoc(ref, { ...change, [field]: deleteField() }));
      await assertFails(updateDoc(ref, { ...change, [field]: "/" }));
    }
    await assertSucceeds(
      updateDoc(ref, {
        ...change,
        ...Object.fromEntries(fields.map((field) => [field, "main"])),
      }),
    );
    await assertSucceeds(setDoc(ref, { rev: 3, op: "archive", deleted: true }));
  }
  for (const kind of ["cards", "accounts"]) {
    await assertFails(
      setDoc(doc(user, version + kind + "/bad id"), {
        ...data[kind],
        op: "create",
        rev: 1,
      }),
    );
  }
  const imported = doc(user, version + "imports/from_bank");
  const initial = {
    ...data.imports,
    op: "create",
    rev: 1,
    origin: "account:main",
    method: "debit",
  };
  await assertSucceeds(setDoc(imported, initial));
  const invalidRef = doc(user, version + "imports/bad");
  for (const invalid of [
    { batch: "not-a-uuid" },
    { origin: "account:b/other" },
    { origin: "unknown:main" },
    { target: "users/other" },
    { target: "x".repeat(513) },
    { reason: "x".repeat(257) },
    { conflict: "x".repeat(513) },
    { conflict: {} },
    { amount: 0 },
    { amount: 0.5 },
    { date: "2026-11" },
    { first: "2026-99" },
    { cat: "" },
    { name: null },
    { method: "legacy" },
    { status: "invalid" },
    { raw: "bank file" },
  ]) {
    await assertFails(setDoc(invalidRef, { ...initial, ...invalid }));
    await assertFails(updateDoc(imported, { ...change, ...invalid }));
  }
  await assertFails(updateDoc(imported, { ...change, origin: "card:main" }));
  for (const field of Object.keys(data.imports)) {
    await assertFails(
      updateDoc(imported, { ...change, [field]: deleteField() }),
    );
  }
  await assertSucceeds(
    updateDoc(imported, {
      ...change,
      status: "conflict",
      conflict: "new",
      target: "old_2026-12_1",
    }),
  );
  await assertSucceeds(
    updateDoc(imported, {
      rev: 3,
      op: "resolve",
      status: "linked",
      conflict: deleteField(),
    }),
  );
  for (const kind of [
    "transactions",
    "payments",
    "cards",
    "overrides",
    "budgets",
    "categories",
    "accounts",
    "imports",
  ]) {
    const path = version + kind;
    const ref = doc(user, path, "item");
    const payload = { rev: 1, op: "first", deleted: false, ...data[kind] };
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(setDoc(ref, payload));
    await assertSucceeds(getDocs(collection(user, path)));
    for (const context of others) {
      const foreign = doc(context, path, "item");
      await assertFails(getDoc(foreign));
      await assertFails(getDocs(collection(context, path)));
      await assertFails(setDoc(doc(context, path, "new"), payload));
      await assertFails(updateDoc(foreign, { rev: 2, op: "edit" }));
      await assertFails(deleteDoc(foreign));
    }
    await assertFails(updateDoc(ref, { rev: 2, op: "edit", extra: true }));
    const patch = kind === "payments" ? { history: [payment, payment] } : {};
    await assertSucceeds(updateDoc(ref, { rev: 2, op: "edit", ...patch }));
    await assertFails(updateDoc(ref, { rev: 2, op: "duplicate" }));
    await assertFails(updateDoc(ref, { rev: 3, op: "edit" }));
    await assertFails(updateDoc(ref, { rev: 3, op: deleteField() }));
    await assertFails(updateDoc(ref, { rev: 3, op: "update", amount: -1 }));
    await assertFails(updateDoc(ref, { rev: 3, op: "update", uid: "bia" }));
    await assertFails(deleteDoc(ref));
    if (kind === "payments") {
      await assertFails(
        updateDoc(ref, { rev: 3, op: "erase", history: [payment] }),
      );
      await assertFails(
        updateDoc(ref, {
          rev: 3,
          op: "rewrite",
          history: [payment, { ...payment, amount: 10 }, payment],
        }),
      );
    } else {
      await assertSucceeds(
        updateDoc(ref, { rev: 3, op: "archive", deleted: true }),
      );
    }
  }
  for (const invalid of [
    { rev: 0 },
    { rev: 2 },
    { rev: 1.5 },
    { uid: "bia" },
    { deleted: "no" },
    { op: "" },
    { op: "x".repeat(257) },
    { amount: -1 },
    { amount: 0.02 },
    { amount: "10" },
    { amount: Number.MAX_SAFE_INTEGER + 1 },
    { count: 0 },
    { due: 32 },
    { method: "x" },
    { first: "2026-13" },
    { admin: true },
  ]) {
    await assertFails(
      setDoc(doc(user, version + "transactions/invalid"), {
        ...row,
        ...invalid,
      }),
    );
  }
  await assertFails(setDoc(doc(user, version + "unknown/new"), row));
  await assertFails(getDoc(doc(user, version + "payments/item/private/child")));
  const legacy = {
    "months/2026-12": {
      incomes: [],
      expenses: [],
      updatedAt: serverTimestamp(),
    },
    "profile/info": {
      name: "Ana",
      username: "ana",
      createdAt: serverTimestamp(),
    },
    "recurring/id": {
      name: "Casa",
      value: 123,
      category: "house",
      frequency: "fixed",
      subItems: [],
      installmentsCount: 0,
      startMonth: "2026-01",
      createdAt: serverTimestamp(),
    },
  };
  legacy["recurring_incomes/id"] = {
    ...legacy["recurring/id"],
    frequency: "installments",
    installmentsCount: 3,
  };
  for (const [path, data] of Object.entries(legacy)) {
    await assertSucceeds(setDoc(doc(user, base + path), data));
    await assertSucceeds(getDoc(doc(user, base + path)));
    for (const context of others) {
      await assertFails(getDoc(doc(context, base + path)));
      await assertFails(setDoc(doc(context, base + path), data));
    }
  }
  for (const kind of ["profile", "months", "recurring", "recurring_incomes"]) {
    await assertSucceeds(getDocs(collection(user, base + kind)));
  }
  await assertFails(
    setDoc(doc(user, base + "months/2026-13"), legacy["months/2026-12"]),
  );
  await assertSucceeds(
    updateDoc(doc(user, base + "recurring/id"), { exceptions: ["2026-12"] }),
  );
  await assertFails(
    updateDoc(doc(user, base + "recurring/id"), { value: "wrong" }),
  );
  const historyRef = doc(user, version + "payments/history");
  const first = { ...payment, groupId: "pay-a" };
  const second = { ...payment, groupId: "pay-b" };
  const third = { ...payment, groupId: "pay-c" };
  const revised = { ...second, amount: 90000, date: "2026-12-21" };
  const changePayment = (rev, history, extra = {}) => ({
    rev, history, op: "pay-" + rev, ...extra,
  });
  await assertFails(setDoc(historyRef, changePayment(1, [])));
  await assertFails(setDoc(historyRef, changePayment(1, [first], { editIndex: 0 })));
  await assertFails(setDoc(historyRef, changePayment(1, [{ ...first, groupId: "/" }])));
  await assertSucceeds(setDoc(historyRef, changePayment(1, [first])));
  await assertSucceeds(setDoc(historyRef, changePayment(2, [first, second])));
  await assertSucceeds(setDoc(historyRef, changePayment(3, [first, second, third])));
  const edit = changePayment(4, [first, revised, third], { editIndex: 1 });
  for (const other of others) {
    await assertFails(setDoc(doc(other, version + "payments/history"), edit));
  }
  for (const invalid of [
    { rev: 3 }, { editIndex: 0 }, { editIndex: -1 }, { editIndex: 3 },
    { editIndex: "1" }, { history: [first, first, third] },
    { history: [first, { ...revised, amount: 0 }, third] },
    { history: [first, { ...revised, date: "err" }, third] },
    { history: [first, { ...revised, extra: 1 }, third] },
    { history: [revised, third] }, { history: [third, first] },
    { history: [first, revised, first] }, { history: [first] },
    { history: [] }, { deleted: true },
  ]) {
    await assertFails(setDoc(historyRef, { ...edit, ...invalid }));
  }
  await assertSucceeds(setDoc(historyRef, edit));
  await assertFails(deleteDoc(historyRef));
  await assertSucceeds(setDoc(historyRef, changePayment(5, [first, third], { editIndex: 1 })));
  await assertSucceeds(setDoc(historyRef, changePayment(6, [third], { editIndex: 0 })));
  await assertSucceeds(setDoc(historyRef, changePayment(7, [], { editIndex: 0 })));
  await assertSucceeds(setDoc(historyRef, changePayment(8, [payment])));
  const legacyAppend = changePayment(9, [payment, second], { legacyGroup: "pay-8", legacyIndex: 0 });
  for (const bad of [{ legacyGroup: "/" }, { legacyIndex: 1 }, { legacyIndex: 2 }]) {
    await assertFails(setDoc(historyRef, { ...legacyAppend, ...bad }));
  }
  await assertSucceeds(setDoc(historyRef, legacyAppend));
  await assertSucceeds(setDoc(historyRef, changePayment(10, [payment, revised], {
    editIndex: 1, legacyGroup: "pay-8", legacyIndex: 0,
  })));
  await assertSucceeds(setDoc(historyRef, changePayment(11, [first, revised], { editIndex: 0 })));
  const otherSession = env.authenticatedContext("ana").firestore();
  const attempts = await Promise.allSettled(
    [user, otherSession].map((db, i) =>
      runTransaction(db, async (tx) => {
        const ref = doc(db, version + "payments/race");
        const snap = await tx.get(ref);
        if (snap.exists()) throw Error("stale");
        tx.set(ref, { history: [payment], op: "race" + i, rev: 1 });
      }),
    ),
  );
  if (
    attempts.filter((x) => x.status === "fulfilled").length !== 1 ||
    (await getDoc(doc(user, version + "payments/race"))).data().history
      .length !== 1
  )
    throw Error("duplicated");
  console.log(
    "OK: isolamento por UID, revisões, validação e compatibilidade com o histórico.",
  );
} finally {
  await env.cleanup();
}
