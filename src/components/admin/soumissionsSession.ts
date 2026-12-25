"use server";

import { redirect } from "next/navigation";

import { deconnecterComite } from "@/server/actions/session";

import { oublierRecherches } from "./comptes/cookiesComite";
import { CONNEXION } from "./url";

export async function seDeconnecter(): Promise<void> {
  await deconnecterComite();
  await oublierRecherches();
  redirect(CONNEXION);
}
