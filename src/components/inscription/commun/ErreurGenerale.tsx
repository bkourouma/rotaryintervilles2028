"use client";

import { useEffect, useRef } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import type { Erreurs } from "@/server/types";

/**
 * Erreur `_global`, annoncée et amenée sous les yeux. Une page qui appelle ensuite
 * `focaliserPremiereErreur` dans son effet garde la priorité au champ en erreur.
 */
export function ErreurGenerale({ erreurs }: { erreurs: Erreurs }) {
  const messages = erreurs._global;
  const bandeau = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages?.length) bandeau.current?.focus();
  }, [messages]);

  if (!messages?.length) return null;
  return (
    <Bandeau ref={bandeau} type="erreur" tabIndex={-1}>
      {messages.join(" ")}
    </Bandeau>
  );
}
