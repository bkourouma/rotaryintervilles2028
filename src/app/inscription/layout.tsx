import type { ReactNode } from "react";

import { CoqueParcours } from "@/components/inscription/coque/CoqueParcours";

export default function LayoutInscription({ children }: { children: ReactNode }) {
  return <CoqueParcours>{children}</CoqueParcours>;
}
