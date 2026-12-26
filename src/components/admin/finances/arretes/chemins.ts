export const CHEMIN_ARRETES = "/admin/finances/rapports/arretes";
export const lienArrete = (id: string) => `${CHEMIN_ARRETES}/${encodeURIComponent(id)}`;
export const lienExportArrete = (id: string) =>
  `/api/budget/arretes/${encodeURIComponent(id)}/export`;
export const CHEMIN_REGLAGES = "/admin/finances/reglages";
