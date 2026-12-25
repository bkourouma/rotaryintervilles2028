import type { ReactNode } from "react";

import { Coque } from "@/components/site/Coque";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return <Coque>{children}</Coque>;
}
