import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder } from "@/components/admin/format";
import { exigerCompte } from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { CarteMessage } from "@/components/admin/messages/CarteMessage";
import { Pagination } from "@/components/admin/Pagination";
import { construireLien, lirePage, type ParametresUrl } from "@/components/admin/url";
import { listerMessagesContact } from "@/server/actions/admin";

import styles from "./page.module.css";

export const metadata: Metadata = { title: "Messages reçus" };

const CHEMIN = "/admin/messages";
const PAR_PAGE = 15;

export default async function PageMessages({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const file = await lireListe(lirePage(parametres), (page) =>
    listerMessagesContact({ page, parPage: PAR_PAGE }),
  );
  const lien = (page: number) => construireLien(CHEMIN, { page });

  return (
    <>
      <EnTetePage
        titre="Messages reçus"
        description={
          file.total > 0
            ? `${accorder(file.total, "message")}, du plus récent au plus ancien.`
            : undefined
        }
      />
      {file.total === 0 ? (
        <EtatVide titre="Aucun message pour l’instant">
          Les messages envoyés par le formulaire de contact du site apparaîtront ici, du plus
          récent au plus ancien.
        </EtatVide>
      ) : (
        <ol role="list" className={styles.file}>
          {file.elements.map((message) => (
            <li key={message.id}>
              <CarteMessage
                cle={message.id}
                objet={`Re\u00A0: ${message.sujet}`}
                titre={message.sujet}
                expediteur={`${message.prenoms} ${message.nom}`}
                date={message.createdAt}
                email={message.email}
                telephone={message.telephone}
                texte={message.message}
              />
            </li>
          ))}
        </ol>
      )}
      <Pagination page={file.page} pages={file.pages} lien={lien} />
    </>
  );
}
