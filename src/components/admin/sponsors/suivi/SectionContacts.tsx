import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { Marque } from "@/components/admin/Statut";
import { LienCourriel, LienTelephone } from "@/components/admin/Valeurs";
import { lienEntreprise } from "@/components/admin/sponsors/chemins";
import { Titre } from "@/components/ui/Titre";
import { profilSponsoringConnecte } from "@/server/sponsors/action";
import { peutGererSponsors } from "@/server/sponsors/droits";
import type { FicheEntreprise } from "@/server/sponsors/entreprises/lectures";

import { ajouterContact, modifierContact, supprimerContact } from "./actions";
import { Formulaire, type SaisieSuivi } from "./Formulaire";
import { nomContact } from "./logique";
import styles from "./suivi.module.css";

type Contact = FicheEntreprise["contacts"][number];

const saisies = (c?: Contact): SaisieSuivi[] => [
  { nom: "nom", label: "Nom", required: true, maxLength: 120, initiale: c?.nom },
  { nom: "prenoms", label: "Prénoms", maxLength: 120, initiale: c?.prenoms ?? "" },
  { nom: "fonction", label: "Fonction", maxLength: 80, initiale: c?.fonction ?? "" },
  { nom: "telephone", label: "Téléphone", type: "tel", initiale: c?.telephone ?? "" },
  { nom: "email", label: "E-mail", type: "email", initiale: c?.email ?? "" },
  { genre: "case", nom: "principal", label: "Contact principal", initiale: c?.principal },
];

export async function SectionContacts({ entreprise }: { entreprise: FicheEntreprise }) {
  const profil = await profilSponsoringConnecte();
  const gerer = profil !== null && peutGererSponsors(profil);
  const retour = lienEntreprise(entreprise.id);

  return (
    <section id="contacts" className={styles.section} aria-labelledby="contacts-titre">
      <Titre niveau={2} taille="m" id="contacts-titre">
        Contacts
      </Titre>
      {entreprise.contacts.length === 0 ? (
        <p>Aucun contact. Ajoutez la personne à joindre dans cette entreprise.</p>
      ) : (
        <ul className={styles.liste}>
          {entreprise.contacts.map((contact) => {
            const nom = nomContact(contact);
            return (
              <li key={contact.id} className={styles.article}>
                <div className={styles.reperes}>
                  <Titre niveau={3} taille="s">
                    {nom}
                  </Titre>
                  {contact.principal ? (
                    <Marque ton="terre" signe="coche">
                      Contact principal
                    </Marque>
                  ) : null}
                </div>
                {contact.fonction ? <p>{contact.fonction}</p> : null}
                <div className={styles.liens}>
                  {contact.telephone ? <LienTelephone numero={contact.telephone} /> : null}
                  {contact.email ? <LienCourriel adresse={contact.email} /> : null}
                </div>
                {gerer ? (
                  <div className={styles.commandes}>
                    <Formulaire
                      ancre={`contact-modifier-${contact.id}`}
                      depliant={{ libelle: "Modifier", precision: `le contact ${nom}` }}
                      action={modifierContact}
                      retour={retour}
                      champs={{ contactId: contact.id }}
                      saisies={saisies(contact)}
                      envoyer="Enregistrer le contact"
                    />
                    <ConfirmationAction
                      ancre={`contact-supprimer-${contact.id}`}
                      libelle="Supprimer"
                      precision={`le contact ${nom}`}
                      couleurLibelle="lilas"
                      action={supprimerContact}
                      retour={retour}
                      champs={{ contactId: contact.id }}
                      envoyer="Supprimer définitivement"
                      enCours="Suppression…"
                      couleur="corail"
                      icone="croix"
                    >
                      <p>Ce contact sera effacé de la fiche. C’est définitif.</p>
                    </ConfirmationAction>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {gerer ? (
        <div className={styles.commandes}>
          <Formulaire
            ancre="contact-ajout"
            depliant={{ libelle: "Ajouter un contact", precision: "à cette entreprise" }}
            action={ajouterContact}
            retour={retour}
            champs={{ entrepriseId: entreprise.id }}
            saisies={saisies()}
            envoyer="Ajouter le contact"
          />
        </div>
      ) : null}
    </section>
  );
}
