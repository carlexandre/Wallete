import { useEffect, useState } from "react";
import { auth } from "./store";

const inbox = "wallete-review-v1";
const deviceKey = "wallete-push-owner";
const detailsKey = "wallete-push-details";
export const endpoint = location.origin + "/api/push";
export type Review = {
  id: string;
  uid: string;
  text: string;
  test: boolean;
  created: number;
};
export const installed = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const supported = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;
export const registered = (uid: string) =>
  localStorage.getItem(deviceKey) === uid;
export const detailsEnabled = () => localStorage.getItem(detailsKey) === "yes";

async function post(body: object, token?: string) {
  const result = await fetch(endpoint, {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!result.ok) {
    if (result.status === 410)
      throw Error(
        "Inscrição expirada. Desative, ative novamente e troque o código no Atalhos.",
      );
    if (result.status === 401)
      throw Error("Confira a sessão no Wallete e gere o código novamente.");
    throw Error(
      "Não foi possível enviar. Verifique a internet e a inscrição deste aparelho.",
    );
  }
  return result.json();
}
export async function disconnect() {
  if ("serviceWorker" in navigator) {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (
      sub &&
      !(await sub.unsubscribe()) &&
      (await reg?.pushManager.getSubscription())
    )
      throw Error("Não foi possível desativar. Confira a conexão.");
    if (reg?.getNotifications)
      (await reg.getNotifications()).forEach((n) => n.close());
  }
  if ("caches" in window) await caches.delete(inbox);
  localStorage.removeItem(deviceKey);
  localStorage.removeItem(detailsKey);
}
export async function activate(uid: string, details: boolean) {
  if (!uid || auth.currentUser?.uid !== uid || !installed() || !supported())
    throw Error("Entre pelo ícone do Wallete na Tela de Início.");
  if ((await Notification.requestPermission()) !== "granted")
    throw Error(
      "Permita os avisos em Ajustes do iPhone → Notificações → Wallete.",
    );
  const res = await fetch(endpoint, { cache: "no-store" });
  if (!res.ok) throw Error("Serviço indisponível. Tente novamente mais tarde.");
  const { publicKey } = await res.json();
  const reg = await navigator.serviceWorker.ready;
  if (!registered(uid) && (await reg.pushManager.getSubscription()))
    await disconnect();
  await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: Uint8Array.from(
      atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")),
      (c) => c.charCodeAt(0),
    ),
  });
  localStorage.setItem(deviceKey, uid);
  localStorage.setItem(detailsKey, details ? "yes" : "no");
}
export async function issue(uid: string): Promise<string> {
  const user = auth.currentUser;
  if (!user || uid !== user.uid || !registered(uid))
    throw Error("Ative os avisos neste aparelho.");
  const sub = await (
    await navigator.serviceWorker.ready
  ).pushManager.getSubscription();
  if (!sub || Notification.permission !== "granted")
    throw Error(
      "Desative e ative os avisos de novo. Confira a permissão em Ajustes do iPhone.",
    );
  const { code } = await post(
    { subscription: sub.toJSON(), details: detailsEnabled() },
    await user.getIdToken(),
  );
  return code;
}
export async function testPush(uid: string) {
  await post({ codigo: await issue(uid), teste: true });
}
export async function removeReview(id: string) {
  await (await caches.open(inbox)).delete("/_review/" + id);
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg?.getNotifications)
    (await reg.getNotifications({ tag: "wallete-" + id })).forEach((n) =>
      n.close(),
    );
}
export function useInbox(uid: string) {
  const [rows, setRows] = useState<Review[]>([]);
  const [requested, select] = useState<string | null>(() =>
    new URLSearchParams(location.search).get("push"),
  );
  useEffect(() => {
    if (!uid || !("caches" in window) || !("serviceWorker" in navigator))
      return;
    let live = true;
    async function load() {
      if (!registered(uid)) {
        if (live) setRows([]);
        return;
      }
      const cache = await caches.open(inbox);
      const items: Review[] = [];
      for (const key of await cache.keys()) {
        const item = await (await cache.match(key))?.json();
        if (!item || item.created < Date.now() - 86400000) {
          await cache.delete(key);
          continue;
        }
        if (item.uid === uid) items.push(item);
      }
      if (live) setRows(items.sort((a, b) => b.created - a.created));
    }
    function refresh() {
      load().catch(() => {});
    }
    function receive(e: MessageEvent) {
      if (e.data?.type === "wallete-open") select(e.data.id);
      if (["wallete-open", "wallete-inbox"].includes(e.data?.type)) refresh();
    }
    refresh();
    navigator.serviceWorker.addEventListener("message", receive);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("wallete-inbox", refresh);
    return () => {
      live = false;
      navigator.serviceWorker.removeEventListener("message", receive);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("wallete-inbox", refresh);
    };
  }, [uid]);
  function dismiss(id: string) {
    setRows((old) => old.filter((item) => item.id !== id));
    removeReview(id).catch(() => {});
  }
  return { rows, requested, select, dismiss };
}
