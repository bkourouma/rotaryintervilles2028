import { decalage, paginer } from "@/server/admin/pagination";
import { db } from "@/server/db";

type Pagination = { page: number; parPage: number };

const recentsDAbord = [{ createdAt: "desc" }, { id: "desc" }] as const;

export async function listerMessagesContact(pagination: Pagination) {
  const [total, elements] = await Promise.all([
    db.contactMessage.count(),
    db.contactMessage.findMany({ orderBy: [...recentsDAbord], ...decalage(pagination) }),
  ]);
  return paginer(elements, total, pagination);
}

export async function listerDemandesPartenariat(pagination: Pagination) {
  const [total, elements] = await Promise.all([
    db.partnerRequest.count(),
    db.partnerRequest.findMany({ orderBy: [...recentsDAbord], ...decalage(pagination) }),
  ]);
  return paginer(elements, total, pagination);
}

export type MessageContact = Awaited<
  ReturnType<typeof listerMessagesContact>
>["elements"][number];
export type DemandePartenariat = Awaited<
  ReturnType<typeof listerDemandesPartenariat>
>["elements"][number];
