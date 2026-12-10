// Pré-rendu SEO, exécuté après le build (script npm « postbuild »).
//
// Le site est une application React : sans ce script, chaque URL renvoie la même page vide,
// sans <title> ni description, que Google peut indexer avant la fin du chargement
// (« Sans titre — Chargement du site E-GUITAP… »). Pour chaque page publique, on écrit
// donc un fichier HTML qui contient déjà :
//   - le titre, la description, le lien canonique et les balises de partage de la page ;
//   - les données structurées WebSite + Organization sur l'accueil (nom du site dans Google) ;
//   - un contenu textuel minimal (titre, résumé, liens) masqué visuellement, que React remplace.
// Les textes viennent de src/content/pageMeta.ts (même source que les pages) et du contenu
// publié lu avec la clé publique (les règles RLS ne renvoient que le publié) : rien n'est inventé.
//
// Fichiers produits dans dist/ :
//   index.html, <page>/index.html, offres/<slug>/index.html, projets/<slug>/index.html,
//   app.html (coquille neutre des routes non pré-rendues : admin, nouvelle offre…),
//   404.html (servi avec le statut 404 par Vercel), sitemap.xml, ligne « Sitemap: » de robots.txt.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { NOT_FOUND_META, PAGE_META, SITE_NAME, fullTitle, offerMeta, projectMeta } from '../src/content/pageMeta.ts';
import { LAND_DISCLAIMER } from '../src/content/landProjects.ts';

for (const file of ['.env.local', '.env']) {
  try {
    if (existsSync(file)) process.loadEnvFile(file);
  } catch {
    // Fichier illisible : on continue avec les variables déjà définies.
  }
}

const site = (process.env.VITE_SITE_URL ?? '').trim().replace(/\/+$/, '');
const supabaseUrl = (process.env.VITE_SUPABASE_URL ?? '').trim();
const key = (process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();

const HEAD = /<!-- prerender:head[\s\S]*?<!-- \/prerender:head -->/;
const BODY = /<!-- prerender:body -->[\s\S]*?<!-- \/prerender:body -->/;
const template = readFileSync('dist/index.html', 'utf8');
if (!HEAD.test(template) || !BODY.test(template)) {
  throw new Error('prerender : repères <!-- prerender:head --> / <!-- prerender:body --> absents de index.html.');
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (path) => (/^https?:\/\//i.test(path) ? path : `${site}${path}`);
const jsonLd = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

async function rest(path) {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}

// Contenu publié, avec les mêmes filtres que src/data/siteContent.ts.
let offers = [];
let projects = [];
if (supabaseUrl && key) {
  try {
    const [domains, landProjects] = await Promise.all([
      rest(
        'activity_domains?select=sort_order,activity_services(slug,title,summary,updated_at,publication,availability,sort_order)' +
          '&publication=eq.publie&availability=neq.non_confirmee&order=sort_order',
      ),
      rest('land_projects?select=slug,name,area_ha,summary,updated_at&publication=eq.publie&order=sort_order'),
    ]);
    offers = domains.flatMap((d) =>
      d.activity_services
        .filter((s) => s.publication === 'publie' && s.availability !== 'non_confirmee')
        .sort((a, b) => a.sort_order - b.sort_order),
    );
    projects = landProjects.map((p) => ({ ...p, areaHa: Number(p.area_ha) }));
  } catch (error) {
    console.log(`prerender : contenu non lu (${error.message}) ; pages fixes uniquement.`);
  }
}

const NAV = [
  ['/', 'Accueil'],
  ['/entreprise', "L'entreprise"],
  ['/activites', 'Nos activités'],
  ['/offres', 'Nos offres'],
  ['/projets', 'Nos projets'],
  ['/contact', 'Contact'],
];
const list = (items) => (items.length ? `<ul>${items.map(([href, label]) => `<li><a href="${esc(href)}">${esc(label)}</a></li>`).join('')}</ul>` : '');
const offerLinks = () => list(offers.map((o) => [`/offres/${o.slug}`, o.title]));
const projectLinks = () => list(projects.map((p) => [`/projets/${p.slug}`, p.name]));

/** Balises du <head> d'une page. Marquées data-prerender : React les retire une fois les siennes en place. */
function head({ path, meta, image, noindex, canonical = true, structured }) {
  const title = fullTitle(meta.title);
  const tags = [`<title data-prerender>${esc(title)}</title>`];
  if (meta.description) tags.push(`<meta data-prerender name="description" content="${esc(meta.description)}" />`);
  if (noindex) tags.push('<meta data-prerender name="robots" content="noindex" />');
  if (site && canonical && !noindex) {
    tags.push(
      `<link data-prerender rel="canonical" href="${esc(abs(path))}" />`,
      `<meta data-prerender property="og:title" content="${esc(title)}" />`,
      `<meta data-prerender property="og:description" content="${esc(meta.description)}" />`,
      `<meta data-prerender property="og:url" content="${esc(abs(path))}" />`,
      `<meta data-prerender property="og:image" content="${esc(abs(image ?? '/og/default.png'))}" />`,
      `<meta data-prerender name="twitter:card" content="summary_large_image" />`,
    );
    if (!image) {
      tags.push('<meta data-prerender property="og:image:width" content="1200" />', '<meta data-prerender property="og:image:height" content="630" />');
    }
  }
  if (structured) tags.push(`<script data-prerender type="application/ld+json">${jsonLd(structured)}</script>`);
  // Repères conservés : le script peut être relancé sur un dist/ déjà traité.
  return ['<!-- prerender:head -->', ...tags, '<!-- /prerender:head -->'].join('\n    ');
}

/** Contenu textuel de secours : lisible par les robots et les lecteurs d'écran, remplacé par React. */
function body({ h1, intro, extra = '' }) {
  return `<!-- prerender:body --><div class="sr-only"><h1>${esc(h1)}</h1>${intro ? `<p>${esc(intro)}</p>` : ''}${extra}<nav aria-label="Pages du site">${list(NAV)}</nav></div><!-- /prerender:body -->`;
}

function render(page) {
  return template.replace(HEAD, head(page)).replace(BODY, body(page.body ?? { h1: page.meta.title, intro: page.meta.description }));
}

function write(file, html) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

const homeStructuredData = site && [
  { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${site}/#site`, name: SITE_NAME, url: `${site}/`, inLanguage: 'fr' },
  { '@context': 'https://schema.org', '@type': 'Organization', '@id': `${site}/#organisation`, name: SITE_NAME, url: `${site}/`, logo: `${site}/icon-512.png` },
];

const disclaimer = `<p>${esc(LAND_DISCLAIMER)}</p>`;
const pages = [
  {
    path: '/',
    meta: PAGE_META['/'],
    structured: homeStructuredData || undefined,
    body: { h1: fullTitle(SITE_NAME), intro: PAGE_META['/'].description },
  },
  ...Object.entries(PAGE_META)
    .filter(([path]) => path !== '/')
    .map(([path, meta]) => ({
      path,
      meta,
      body: {
        h1: meta.title,
        intro: meta.description,
        extra: path === '/offres' || path === '/activites' ? offerLinks() : path === '/projets' ? projectLinks() + (projects.length ? disclaimer : '') : '',
      },
    })),
  ...offers.map((o) => ({
    path: `/offres/${o.slug}`,
    meta: offerMeta(o),
    lastmod: o.updated_at,
    body: { h1: o.title, intro: o.summary, extra: '<p>Sur devis.</p>' },
  })),
  ...projects.map((p) => ({
    path: `/projets/${p.slug}`,
    meta: projectMeta(p),
    lastmod: p.updated_at,
    body: { h1: p.name, intro: p.summary, extra: disclaimer },
  })),
];

for (const page of pages) {
  write(page.path === '/' ? 'dist/index.html' : `dist${page.path}/index.html`, render(page));
}
// Routes non pré-rendues (administration, offre publiée depuis le dernier build…) : coquille neutre,
// sans lien canonique ni description, pour ne jamais leur attribuer ceux d'une autre page.
write('dist/app.html', template.replace(HEAD, head({ path: '/', meta: { title: SITE_NAME, description: '' }, canonical: false })).replace(BODY, '<!-- prerender:body --><!-- /prerender:body -->'));
write('dist/404.html', render({ path: '/404', meta: NOT_FOUND_META, noindex: true }));
console.log(`prerender : ${pages.length} pages, app.html, 404.html.`);

if (!site) {
  console.log('sitemap.xml : non généré (VITE_SITE_URL non défini).');
} else {
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map(({ path, lastmod }) => `  <url><loc>${esc(abs(path))}</loc>${lastmod ? `<lastmod>${lastmod.slice(0, 10)}</lastmod>` : ''}</url>`),
    '</urlset>',
    '',
  ].join('\n');
  writeFileSync('dist/sitemap.xml', xml);
  if (!readFileSync('dist/robots.txt', 'utf8').includes('Sitemap:')) {
    appendFileSync('dist/robots.txt', `\nSitemap: ${site}/sitemap.xml\n`);
  }
  console.log(`sitemap.xml : ${pages.length} adresses.`);
}
