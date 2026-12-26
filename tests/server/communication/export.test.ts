import {
  administrateur,
  habilite,
  membre,
  seConnecter,
  viderCommunication,
} from "./helpers";

import { beforeEach, expect, it, vi } from "vitest";

import { GET } from "@/app/api/communication/export/route";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);

beforeEach(viderCommunication);

async function campagne(typeCible: "COMITE" | "INSCRITS", auteurId: string) {
  const { id } = await db.campagne.create({
    data: {
      nom: "Campagne fictive",
      canal: "EMAIL",
      categorie: "PRATIQUE",
      corps: "Texte.",
      typeCible,
      filtres: {},
      statut: "TERMINEE",
      auteurId,
      destinataires: {
        create: {
          cle: "a@example.test",
          nomAffiche: "=FORMULE()",
          email: "a@example.test",
          telephone: "+2250700000001",
          variables: {},
          statut: "ENVOYE",
        },
      },
    },
  });
  return id;
}

const exporter = (id: string) =>
  GET(new Request(`http://localhost/api/communication/export?campagneId=${id}`));

it("exporte en neutralisant les formules et journalise sans adresse", async () => {
  const admin = await administrateur();
  const id = await campagne("INSCRITS", admin.id);
  await seConnecter(await habilite());
  const reponse = await exporter(id);
  expect(reponse.status).toBe(200);
  expect(reponse.headers.get("content-disposition")).toContain("attachment");
  const csv = await reponse.text();
  expect(csv).toContain(`"'=FORMULE()";"a@example.test";"(+225) 07 00 00 00 01";"Envoyé"`);
  const journal = await db.journalAudit.findMany();
  expect(journal).toEqual([expect.objectContaining({ action: "EXPORT_CSV", cible: id })]);
  expect(JSON.stringify(journal)).not.toContain("@");
});

it("refuse sans session, sans visibilité et sans droit d'export", async () => {
  const admin = await administrateur();
  const inscrits = await campagne("INSCRITS", admin.id);
  const comite = await campagne("COMITE", admin.id);
  expect((await exporter(inscrits)).status).toBe(401);
  await seConnecter(await membre("transport"));
  expect((await exporter(inscrits)).status).toBe(404);
  expect((await exporter(comite)).status).toBe(403);
  // L'habilitation n'ouvre pas l'export d'une campagne au comité.
  await seConnecter(await habilite({ nom: "Autre Habilité Fictif" }));
  expect((await exporter(comite)).status).toBe(403);
  expect((await exporter("inconnue")).status).toBe(404);
  expect(await db.journalAudit.count()).toBe(0);
});
