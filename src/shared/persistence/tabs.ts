"use client";

/*
 * Aviso de pestañas duplicadas (IND-00.11): cada pestaña guarda su copia del estado y la última que guarda gana,
 * así que dos pestañas abiertas pueden pisarse el trabajo. Las pestañas se anuncian por un BroadcastChannel.
 */

import { useEffect, useState } from "react";

type Message = { type: "hello" | "here" | "bye"; id: string };

/** Cantidad de otras pestañas de este navegador con el sistema abierto. */
export function useOtherTabs(): number {
  const [others, setOthers] = useState<string[]>([]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const id = crypto.randomUUID();
    const channel = new BroadcastChannel("indapo-pestanas");
    const add = (other: string) => setOthers((current) => (current.includes(other) ? current : [...current, other]));
    const remove = (other: string) => setOthers((current) => current.filter((item) => item !== other));

    channel.onmessage = (event: MessageEvent<Message>) => {
      const message = event.data;
      if (!message || message.id === id) return;
      if (message.type === "bye") return remove(message.id);
      add(message.id);
      if (message.type === "hello") channel.postMessage({ type: "here", id } satisfies Message);
    };
    channel.postMessage({ type: "hello", id } satisfies Message);

    const leave = () => channel.postMessage({ type: "bye", id } satisfies Message);
    window.addEventListener("pagehide", leave);
    return () => {
      leave();
      window.removeEventListener("pagehide", leave);
      channel.close();
    };
  }, []);

  return others.length;
}
