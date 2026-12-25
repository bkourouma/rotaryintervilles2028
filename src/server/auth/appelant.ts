import { createHmac } from "node:crypto";
import { BlockList, isIPv4, isIPv6 } from "node:net";
import { headers } from "next/headers";

import type { Porteur } from "./jetons";
import { appareilConnu } from "./session";
import type { Quota } from "./tentatives";

export const MAX_PAR_CLIENT = 5;
export const MAX_PAR_COMPTE = 20;
export const MAX_GLOBAL = 100;

const reseauxInternes = new BlockList();
reseauxInternes.addSubnet("127.0.0.0", 8);
reseauxInternes.addSubnet("10.0.0.0", 8);
reseauxInternes.addSubnet("172.16.0.0", 12);
reseauxInternes.addSubnet("192.168.0.0", 16);
reseauxInternes.addSubnet("169.254.0.0", 16);
reseauxInternes.addAddress("::1", "ipv6");
reseauxInternes.addSubnet("fc00::", 7, "ipv6");
reseauxInternes.addSubnet("fe80::", 10, "ipv6");

/** Les huit groupes d'une adresse IPv6 valide, sans zéros de tête. */
function groupesIPv6(adresse: string): string[] {
  const canonique = new URL(`http://[${adresse}]`).hostname.slice(1, -1);
  const [debut, fin] = canonique
    .split("::")
    .map((partie) => (partie === "" ? [] : partie.split(":")));
  if (!fin) return debut;
  return [...debut, ...Array(8 - debut.length - fin.length).fill("0"), ...fin];
}

/**
 * Adresse à limiter, d'après `x-forwarded-for`, ou `null` si elle est inconnue.
 *
 * Seule la dernière valeur est retenue : c'est celle qu'ajoute notre proxy, les
 * précédentes étant fournies par le client. Une adresse interne désigne un proxy
 * et non un visiteur : la limiter bloquerait tout le monde à la fois. En IPv6,
 * un abonné dispose d'un réseau /64 entier, traité comme un seul client.
 */
export function adresseClient(transmise: string | null): string | null {
  const adresse = transmise?.split(",").at(-1)?.trim().replace(/%.*$/, "") ?? "";
  if (isIPv4(adresse)) return reseauxInternes.check(adresse) ? null : adresse;
  if (!isIPv6(adresse)) return null;

  const groupes = groupesIPv6(adresse);
  if (groupes.slice(0, 6).join(":") === "0:0:0:0:0:ffff") {
    const [haut, bas] = groupes.slice(6).map((groupe) => parseInt(groupe, 16));
    return adresseClient([haut >> 8, haut & 255, bas >> 8, bas & 255].join("."));
  }
  if (reseauxInternes.check(adresse, "ipv6")) return null;
  return `${groupes.slice(0, 4).join(":")}::/64`;
}

/** Aucune adresse, IP ou e-mail, n'est conservée en clair en base. */
function pseudonyme(cle: Buffer, genre: string, valeur: string): string {
  return createHmac("sha256", cle).update(`${genre}|${valeur}`).digest("hex").slice(0, 16);
}

/**
 * Quotas applicables à une tentative de connexion. Le premier identifie le client.
 *
 * - Par client : une seule adresse ne peut pas épuiser le quota d'un compte.
 * - Par compte : borne une attaque répartie entre plusieurs adresses. Il
 *   s'applique à toute adresse e-mail saisie, qu'un compte existe ou non.
 * - Global : `x-forwarded-for` est falsifiable si le site est exposé sans proxy.
 *
 * Pour que ces deux derniers ne permettent pas de bloquer un membre à distance,
 * un appareil déjà connecté à ce compte ne dépend que de son propre quota.
 */
export async function quotasConnexion(
  cle: Buffer,
  email: string,
  compte: Porteur | null,
): Promise<Quota[]> {
  const appareil = await appareilConnu(compte);
  if (appareil) return [{ cle: `appareil:${appareil}`, maximum: MAX_PAR_CLIENT }];

  const quotas = [
    { cle: `compte:${pseudonyme(cle, "compte", email)}`, maximum: MAX_PAR_COMPTE },
    { cle: "global", maximum: MAX_GLOBAL },
  ];
  const adresse = adresseClient((await headers()).get("x-forwarded-for"));
  if (!adresse) return quotas;
  return [
    { cle: `adresse:${pseudonyme(cle, "adresse", adresse)}`, maximum: MAX_PAR_CLIENT },
    ...quotas,
  ];
}
