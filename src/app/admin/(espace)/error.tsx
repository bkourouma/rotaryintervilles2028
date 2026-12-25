"use client";

import { EcranErreur } from "@/components/admin/EcranErreur";

export default function ErreurEspace({ retry }: { retry: () => void }) {
  return <EcranErreur reessayer={retry} />;
}
