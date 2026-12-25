const TRACES = {
  tableau: "M3 3h5v7H3zM11 3h4v4h-4zM11 10h4v5h-4zM3 13h5v2H3z",
  paiements: "M2.5 5h13v9h-13zM2.5 8.5h13M5.5 11.5h2.5",
  dossiers: "M2.5 14.5v-11h4.5l2 2.5h6.5v8.5z",
  plus: "M3.5 9v.01M9 9v.01M14.5 9v.01",
} as const;

/** Dessins au trait de la barre basse. Décoratifs : le libellé les accompagne toujours. */
export function Pictogramme({ nom }: { nom: keyof typeof TRACES }) {
  return (
    <svg
      viewBox="0 0 18 18"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth={nom === "plus" ? 3 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TRACES[nom]} />
    </svg>
  );
}
