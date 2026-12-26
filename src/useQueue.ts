import { useEffect, useRef, useState } from "react";
import { openDB } from "idb";
import { sendBlock, trusted } from "./store";
import type { Data } from "./finance";
import { blocks, applyLocal } from "./decisions";
import type { Decision } from "./imports";
type Job = { uid: string; id: string; items: Decision[]; start: number };
let handle: ReturnType<typeof openDB> | undefined;
const queue = () =>
  (handle ??= openDB("wallete-imports", 1, {
    upgrade(db) {
      db.createObjectStore("jobs", { keyPath: "id" }).createIndex(
        "owner",
        "uid",
      );
    },
  }));
export function useQueue(uid: string, online: boolean) {
  const [jobs, setJobs] = useState<Job[]>([]),
    [message, notify] = useState(""),
    [tick, wake] = useState(0);
  const running = useRef(false);
  const safe = !!uid && trusted();
  async function refresh() {
    if (safe && !running.current)
      setJobs(
        (await (await queue()).getAllFromIndex("jobs", "owner", uid)).sort(
          (a, b) => a.id.localeCompare(b.id),
        ),
      );
  }
  useEffect(() => {
    if (!safe) return;
    const update = () => {
      refresh()
        .then(() => wake((n) => n + 1))
        .catch(() => notify("Não foi possível ler a fila local."));
    };
    update();
    window.addEventListener("focus", update);
    const timer = setInterval(update, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, [uid, safe]);
  useEffect(() => {
    if (!online || running.current || !jobs.length || !uid) return;
    running.current = true;
    async function drain() {
      for (const job of jobs) {
        if (job.uid !== uid) continue;
        for (const group of blocks(job.items.slice(job.start))) {
          await sendBlock(uid, group, job.id);
          job.start += group.length;
          if (safe) {
            const db = await queue();
            if (job.start === job.items.length) await db.delete("jobs", job.id);
            else await db.put("jobs", job);
          }
          setJobs((list) =>
            list.filter((x) => x.id !== job.id || job.start < job.items.length),
          );
        }
      }
    }
    drain()
      .then(() => {
        notify("");
        wake((n) => n + 1);
      })
      .catch(() => notify("Sincronização interrompida. Tente novamente."))
      .finally(() => {
        running.current = false;
      });
  }, [online, tick, jobs.length, uid]);
  async function enqueue(items: Decision[]) {
    if (!items.length) return;
    const job = {
      uid,
      id: Date.now() + "-" + crypto.randomUUID(),
      items,
      start: 0,
    };
    if (safe) {
      try {
        await (await queue()).add("jobs", job);
      } catch {
        throw Error(
          "Não foi possível salvar no aparelho. Verifique o espaço disponível.",
        );
      }
    } else if (!navigator.onLine)
      throw Error("Conecte-se ou habilite o acesso offline neste aparelho.");
    setJobs((list) => [...list, job]);
    wake((n) => n + 1);
  }
  const active = jobs.filter((j) => j.uid === uid);
  function project(data: Data) {
    if (!active.length) return data;
    const copy = structuredClone(data);
    for (const job of active)
      for (const item of job.items.slice(job.start))
        applyLocal(copy, item, job.id);
    return copy;
  }
  return {
    enqueue,
    project,
    queued: new Set(
      active.flatMap((j) => j.items.slice(j.start).map((i) => i.id)),
    ),
    retry: () => wake((n) => n + 1),
    message:
      message ||
      (active.some((j) => j.start)
        ? "Parcialmente sincronizado"
        : active.length
          ? "Aguardando sincronização"
          : ""),
  };
}
