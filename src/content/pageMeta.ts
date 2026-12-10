import { formatHectares } from './landProjects.ts';

// Titres et descriptions des pages publiques (balises <title> et meta description).
// Source unique : lue par les pages (composant Seo) ET par le pré-rendu du build
// (scripts/prerender.mjs), pour que le HTML servi aux moteurs de recherche soit
// identique à celui affiché une fois le JavaScript chargé.
// Ce fichier est exécuté tel quel par Node : imports avec extension, aucun import de valeur hors de src/content.

export type PageMeta = { title: string; description: string };

export const SITE_NAME = 'E-GUITAP';

/** Titre complet de l'onglet (« Page | E-GUITAP », ou la signature pour l'accueil). */
export const fullTitle = (title: string) =>
  title === SITE_NAME ? `${SITE_NAME} — Construire • Échanger • Développer` : `${title} | ${SITE_NAME}`;

export const PAGE_META = {
  '/': {
    title: SITE_NAME,
    description:
      'E-GUITAP, entreprise guinéenne multisectorielle basée à Dubréka et Conakry : BTP, immobilier et aménagement foncier, commerce général, import-export, et projets fonciers.',
  },
  '/entreprise': {
    title: "L'entreprise",
    description: "E-GUITAP : présentation, mission, vision et valeurs de l'entreprise.",
  },
  '/activites': {
    title: 'Nos activités',
    description:
      "BTP, immobilier et aménagement foncier, commerce général, import-export : les domaines d'activité et prestations d'E-GUITAP.",
  },
  '/offres': {
    title: 'Nos offres',
    description:
      "Le catalogue des offres d'E-GUITAP : BTP, immobilier et aménagement foncier, commerce général, import-export. Demandez un devis en ligne.",
  },
  '/projets': {
    title: 'Nos projets',
    description:
      "Les projets fonciers d'E-GUITAP en Guinée : localisation, superficie annoncée et potentiel de développement de chaque site.",
  },
  '/contact': {
    title: 'Contact',
    description:
      'Contacter E-GUITAP à Dubréka et Conakry : téléphone, WhatsApp, e-mail et demande de renseignements.',
  },
  '/mentions-legales': { title: 'Mentions légales', description: 'Mentions légales du site E-GUITAP.' },
  '/confidentialite': { title: 'Confidentialité', description: 'Politique de confidentialité du site E-GUITAP.' },
} as const satisfies Record<string, PageMeta>;

export const NOT_FOUND_META: PageMeta = {
  title: 'Page introuvable',
  description: "La page demandée n'existe pas ou a été déplacée.",
};

export const offerMeta = (offer: { title: string; summary: string | null }): PageMeta => ({
  title: offer.title,
  description: offer.summary ?? `${offer.title} — offre E-GUITAP, sur devis.`,
});

export const projectMeta = (project: { name: string; areaHa: number; summary: string }): PageMeta => ({
  title: project.name,
  description: `${project.name} — projet foncier E-GUITAP, superficie annoncée de ${formatHectares(project.areaHa)}. ${project.summary}`,
});
