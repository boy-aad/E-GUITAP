# Audit E-GUITAP — version 1 en ligne

> Date : 3 décembre 2026 · Site : https://www.eguitap.com · Commit audité : `51836c4` (`main`)
> Objet : préparer la version de correction (« v1.1 »). Chaque point indique **la priorité**, **le constat**,
> **le risque** et **la correction proposée**. Les règles du `CLAUDE.md` restent la référence.

## Méthode et limites

Vérifié pendant l'audit :

- **Supabase** : conseillers de sécurité et de performance, RLS de toutes les tables, règles du stockage,
  fonctions Edge déployées, journal des notifications, contenu publié.
- **Site en ligne** : en-têtes HTTP, balises servies aux robots, routes, sitemap, formulaire de bout en bout
  (Turnstile → enregistrement → e-mail Resend), rendu mobile 375 px.
- **Code** : `npm run check` / `npm run build` (verts), taille des fichiers, contournements de lint,
  dépendances (`npm audit` : 0 vulnérabilité), échappement HTML (e-mails, JSON-LD).

Non couvert (à faire pendant la v1.1) : mesure Lighthouse sur la production, audit complet au lecteur
d'écran, revue visuelle détaillée de l'administration, test sur un vrai réseau mobile guinéen.

## Synthèse

| Priorité | Nombre | Sens |
|---|---|---|
| **P0 — urgent** | 5 | à corriger avant de faire connaître le site |
| **P1 — important** | 11 | à corriger dans la v1.1 |
| **P2 — amélioration** | 13 | qualité, confort, préparation de la suite |

Points forts constatés : RLS activée sur **toutes** les tables, règles du stockage correctes (documents
fonciers privés, réservés à l'équipe), clés secrètes absentes du navigateur, fonction `admin-users` qui
vérifie JWT **et** rôle administrateur actif, e-mails échappés, JSON-LD protégé, Turnstile + limite par
numéro, en-têtes de sécurité de base, 0 vulnérabilité npm, code strict sans `any`, chaque contournement
de lint justifié.

---

## P0 — Urgent

### P0-1 · Une offre de test est publiée sur le site
- **Constat** : l'offre `test-avec-fatou` (« Test Avec FAtou »), créée le 1er décembre, est en statut
  `publie`. Elle apparaît sur la page d'accueil et sur `/offres/test-avec-fatou`.
- **Risque** : image peu sérieuse, page indexée par Google.
- **Correction** : la passer en brouillon (ou la supprimer) dans l'administration. Ensuite, n'utiliser que
  le statut brouillon pour les essais.

### P0-2 · Mentions légales incomplètes
- **Constat** : dans `company_profile`, les champs `legal_form`, `rccm`, `nif`, `publication_manager` et
  `host_name` sont **vides**. D'après la règle « champ vide = section masquée », la page Mentions légales
  n'affiche ni forme juridique, ni RCCM, ni NIF, ni responsable de publication, ni hébergeur.
- **Risque** : obligation légale non remplie pour un site d'entreprise.
- **Correction** : renseigner ces champs dans l'administration (données du propriétaire, à ne pas
  inventer). Hébergeur : *Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis*.

### P0-3 · Les liens partagés (WhatsApp, Facebook) n'ont ni titre ni image
- **Constat** : le HTML servi (`index.html`) ne contient ni `<title>`, ni `description`, ni `og:title`,
  ni `og:image`. Ces balises sont ajoutées par JavaScript (composant `Seo`), que les robots de WhatsApp,
  Facebook ou LinkedIn n'exécutent pas.
- **Risque** : un lien vers le site partagé sur WhatsApp s'affiche sans aperçu. C'est un canal majeur en
  Guinée.
- **Correction** :
  1. Mettre des valeurs par défaut statiques dans `index.html` : titre, description, `og:title`,
     `og:description`, `og:image` (`/og/default.png` existe déjà), `og:url`, `twitter:card`.
  2. Puis **pré-générer** une page HTML par route publique au build (script maison dans `postbuild`, comme
     `generate-sitemap.mjs`, à partir des mêmes données), pour que chaque offre et chaque projet ait son
     propre aperçu. Cela règle aussi P1-8 et une partie de P1-9.

### P0-4 · Supabase gratuit : le site peut tomber tout seul
- **Constat** : le projet Supabase est en offre gratuite. Il a déjà été **mis en pause** pour inactivité
  (constaté le 1er décembre). En pause, le site affiche « momentanément indisponible ».
- **Risque** : site public hors ligne sans prévenir. Pas de sauvegarde quotidienne garantie en offre
  gratuite.
- **Correction** : passer Supabase en offre **Pro**, qui supprime la mise en pause et ajoute les sauvegardes
  quotidiennes. À défaut, et provisoirement seulement : une requête automatique quotidienne (tâche
  planifiée GitHub Actions) vers une table publique.

### P0-5 · Vercel Hobby : usage commercial non autorisé
- **Constat** : la production est hébergée sur le compte **boy-aad** en offre *Hobby*, que les conditions
  de Vercel réservent aux usages non commerciaux.
- **Risque** : suspension possible du projet.
- **Correction** : passer en offre **Pro**, ou déplacer l'hébergement (Cloudflare Pages ou Netlify
  acceptent un site vitrine commercial en gratuit). Dans ce cas, adapter `vercel.json` et
  `ALLOWED_ORIGINS`.

---

## P1 — Important (v1.1)

### Sécurité

**P1-1 · Pas de double authentification pour l'administration**
- **Constat** : 2 comptes d'équipe, 0 facteur MFA. Un mot de passe volé donne accès à toute
  l'administration, y compris aux demandes, qui contiennent des données personnelles.
- **Correction** : activer le MFA TOTP de Supabase Auth, ajouter un écran d'enrôlement dans
  l'administration et exiger le niveau `aal2` pour les administrateurs : côté client dans `requireStaff`,
  côté SQL dans `private.is_admin()` via `auth.jwt()->>'aal'`.

**P1-2 · Protection contre les mots de passe divulgués désactivée**
- **Constat** : alerte du conseiller de sécurité Supabase (`auth_leaked_password_protection`).
- **Correction** : Supabase → Authentication → Passwords → activer la vérification HaveIBeenPwned. Un
  simple réglage, sans code. [Documentation](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)

**P1-3 · Pas de politique de sécurité du contenu (CSP)**
- **Constat** : aucun en-tête `Content-Security-Policy`.
- **Risque** : aucune protection supplémentaire en cas d'injection de script.
- **Correction** : l'ajouter dans `vercel.json`, d'abord en `Content-Security-Policy-Report-Only` pour
  vérifier, puis en mode bloquant. Base :
  `default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://ddfanksdrhwmdiisuvpb.supabase.co; img-src 'self' data: https://ddfanksdrhwmdiisuvpb.supabase.co; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`.
  Les blocs JSON-LD en ligne demandent un hash ou un nonce, ou leur pré-génération (P0-3).

**P1-4 · Les réponses aux notifications partent dans le vide**
- **Constat** : l'e-mail de notification part de `notifications@eguitap.com`, sans `reply_to`. Le domaine
  n'a **aucune boîte de réception** (MX nul `0 .`).
- **Risque** : si l'équipe clique sur « Répondre », le message est perdu.
- **Correction** : dans `submit-inquiry`, ajouter `reply_to` avec l'e-mail du demandeur quand il est
  fourni. Le nom et le téléphone du demandeur restent dans le corps du message.

**P1-5 · SVG accepté dans le stockage public**
- **Constat** : le bucket `public-media` accepte `image/svg+xml`. Un SVG peut contenir du script, exécuté
  s'il est ouvert directement (sur le domaine `supabase.co`, pas sur eguitap.com).
- **Risque** : faible, car seule l'équipe peut téléverser.
- **Correction** : retirer le SVG des types autorisés (nouvelle migration), ou n'accepter que des SVG
  nettoyés.

### Performance et référencement

**P1-6 · Écran de chargement bloquant avant tout contenu**
- **Constat** : au premier chargement, seul le logo et une barre de progression s'affichent jusqu'à la
  fin des **7 requêtes Supabase** du loader unique (serveur en Irlande).
- **Risque** : sur un réseau mobile guinéen, plusieurs secondes d'écran vide, et autant de visiteurs qui
  partent.
- **Correction** : la pré-génération (P0-3) rend le contenu immédiatement. Sinon : afficher tout de suite
  l'en-tête et le hero, et mettre en cache local la dernière version du contenu (stratégie
  *stale-while-revalidate*).

**P1-7 · Polices chargées depuis Google**
- **Constat** : la feuille Google Fonts bloque l'affichage, ajoute deux connexions et transmet l'adresse IP
  des visiteurs à Google (mentionné dans la politique de confidentialité).
- **Correction** : héberger nous-mêmes Poppins, Inter et Lora en `woff2` (sous-ensemble latin), précharger
  la police des titres et retirer Google de la politique de confidentialité. Ce sont les mêmes polices, la
  règle 17 est respectée.

**P1-8 · Les pages inexistantes répondent « 200 OK »**
- **Constat** : `https://www.eguitap.com/nimportequoi` renvoie le code 200 (la page 404 de l'application,
  mais servie comme une page valide).
- **Risque** : faux contenus aux yeux de Google (*soft 404*).
- **Correction** : avec la pré-génération, servir une vraie `404.html` pour les routes inconnues
  (Vercel le fait nativement). En attendant, `NotFoundPage` ajoute déjà `noindex` (vérifié), ce qui limite
  le problème pour Google.

**P1-9 · Robots sans contenu**
- **Constat** : le HTML servi ne contient que la coquille de l'application. Google exécute le JavaScript
  mais indexe plus lentement, et les autres moteurs (Bing, robots IA) voient une page vide.
- **Correction** : la pré-génération (P0-3) règle aussi ce point. Ensuite, déclarer le site dans **Google
  Search Console** et soumettre `sitemap.xml`.

### Fiabilité

**P1-10 · Aucun contrôle automatique avant la mise en production**
- **Constat** : pas de dossier `.github/` (aucune CI). Vercel lance `npm run build` mais **pas**
  `npm run check`. Une erreur de type ou de lint peut donc partir en production. Aucun test automatisé
  côté application ; seul `supabase/tests/rls_checks.sql` existe, lancé à la main.
- **Correction** :
  - ajouter une GitHub Action sur chaque PR : `npm ci`, `npm run check`, `npm run build` ;
  - rendre ce contrôle obligatoire avant fusion dans `main` (protection de branche) ;
  - ajouter quelques tests ciblés (validation du formulaire, `safeNext`, `serializeJsonLd`) avec
    `node --test`, sans nouvelle dépendance.

**P1-11 · Après chaque mise en ligne, les onglets déjà ouverts peuvent planter**
- **Constat** : `vercel.json` renvoie `index.html` pour **toute** adresse, y compris les fichiers
  `/assets/*.js` qui n'existent plus (vérifié : `/assets/inexistant.js` répond 200 en `text/html`). Un visiteur dont l'onglet était ouvert avant le déploiement reçoit du
  HTML à la place d'un module : la page devient blanche. Cela touche surtout l'administration, chargée en
  différé.
- **Correction** : exclure `/assets/` de la réécriture, et intercepter l'erreur de chargement de module
  (`vite:preloadError`) pour recharger la page une seule fois.

---

## P2 — Améliorations

### Design et expérience

| # | Constat | Proposition |
|---|---|---|
| P2-1 | Le bouton WhatsApp flottant recouvre le bas des cartes de chiffres sur mobile (375 px). | Réserver un espace en bas de page (`padding-bottom` + `env(safe-area-inset-bottom)`), ou masquer le bouton quand le pied de page est visible. |
| P2-2 | Les compteurs affichent « 0 » avant leur animation : sans JavaScript, pour les robots ou sur un réseau lent, le site annonce « 0 domaine, 0 projet ». | Afficher la valeur finale dans le HTML et n'animer que si l'élément est visible. |
| P2-3 | Plusieurs liens font moins de 24 px de haut (liens « En savoir plus », menu). | Zone de clic d'au moins 44 × 44 px sur mobile (recommandation Apple, WCAG 2.5.8). |
| P2-4 | Questions PRD ouvertes : **Q3** (coordonnées du siège pour la carte) et **Q4** (réseaux sociaux ; seul Facebook est renseigné). | Obtenir les réponses du propriétaire et compléter le contenu. |
| P2-5 | Photos hero de 220 à 245 Ko en 1920 px, à la limite de la règle 17. | `srcset` existe déjà par endroits (8 occurrences) : vérifier que chaque photo hero et chaque bannière propose une variante 768 px, pour que le mobile charge environ 80 Ko. |
| P2-6 | Administration non revue visuellement dans cet audit. | Passe dédiée : 375 / 768 / 1280 px, clavier, `prefers-reduced-motion`, contrastes. |

### Code et données

| # | Constat | Proposition |
|---|---|---|
| P2-7 | `supabase/functions/submit-inquiry/index.ts` fait 352 lignes et `InquiryForm.tsx` 262 (règle 18 : moins de 300). | Découper la fonction : validation, Turnstile, e-mail, sujet. Surveiller le formulaire. |
| P2-8 | `staff_profiles` a deux politiques de lecture pour le même rôle (alerte de performance Supabase). | Les fusionner en une politique `OR` (nouvelle migration). |
| P2-9 | 20 index « jamais utilisés » d'après Supabase. | **À garder** : ce sont les index de clés étrangères imposés par la règle 10, et le trafic est encore faible. Réévaluer dans 6 mois. |
| P2-10 | Versions de Node différentes : Vercel en 26.x, poste local en 22.x. | Fixer `"engines": { "node": "22.x" }` (ou 24.x) dans `package.json` et aligner Vercel. |
| P2-11 | Mises à jour mineures disponibles (`supabase-js`, `vite`, `react-router`, `oxlint`) ; `lucide-react` 1.x est une version majeure. | Mettre à jour les mineures dans la v1.1, et traiter `lucide-react` séparément. |
| P2-12 | Limite de 3 demandes par heure par **numéro** uniquement : un robot qui franchit Turnstile peut changer de numéro. | Ajouter une limite par adresse IP (en-tête `cf-connecting-ip`, déjà lu) dans la même table. |
| P2-13 | PRD et README pas à jour : Q5 (domaine Resend) et Q6 (hébergement) sont tranchés. | Mettre à jour le PRD § 10 et le README : Vercel boy-aad, Resend `eguitap.com` vérifié, `RESEND_FROM`. |

### Exploitation (sans code)

- **Surveillance** : sonde de disponibilité gratuite (UptimeRobot ou Better Stack) sur
  `https://www.eguitap.com`, avec alerte par e-mail ou WhatsApp.
- **Statistiques** : Vercel Web Analytics (sans cookie) pour connaître le trafic réel et les pages vues.
- **Google** : Search Console (sitemap) et fiche **Google Business Profile** E-GUITAP (Dubréka / Conakry).
- **E-mail** : une vraie boîte `contact@eguitap.com` (Hostinger Email, Google Workspace ou Zoho) le jour
  où le site affichera une adresse du domaine. Ajouter alors un MX et un rapport DMARC (`rua=`).
- **HSTS** : ajouter `includeSubDomains` une fois tous les sous-domaines en HTTPS.
- **Accès** : le CLI Vercel du poste est connecté à un autre compte (codecrafters-221) que la production
  (boy-aad). Se reconnecter avec `vercel login` sur le bon compte pour éviter les erreurs.

---

## Plan proposé pour la v1.1

1. **Tout de suite, sans code** (propriétaire, environ 30 min) : P0-1, P0-2, P1-2, puis décider P0-4 et
   P0-5 (offres payantes).
2. **Phase A — Visibilité et rapidité** : P0-3 (balises statiques, puis pré-génération), P1-6, P1-7,
   P1-8, P1-9, P2-2.
3. **Phase B — Sécurité** : P1-1 (MFA), P1-3 (CSP), P1-4 (`reply_to`), P1-5 (SVG), P2-8, P2-12.
4. **Phase C — Fiabilité** : P1-10 (CI + tests), P1-11 (modules périmés), P2-7, P2-10, P2-11.
5. **Phase D — Finitions** : P2-1, P2-3, P2-5, P2-6, P2-4 (selon les réponses du propriétaire), P2-13,
   et les points d'exploitation.

Chaque phase se termine, comme d'habitude, par `npm run check`, `npm run build`, une vérification à
375 / 768 / 1280 px, un commit et un compte rendu.
