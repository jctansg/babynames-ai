/*
  One place that turns a language into everything <head> needs: localized
  title and description, canonical + hreflang, Open Graph, Twitter and
  JSON-LD.
*/
import { SITE } from '../content.js';
import { SEO_TEXT } from '../data/seo.js';
import { LANGS, localeOf } from './locales.js';

const KEYWORDS = 'baby names, multicultural baby names, bilingual names, name meanings, pronunciation, AI baby names';
const SOCIAL_DESC = 'A mood in, a name that travels. Meanings and pronunciation that work in English and a second language.';
const TWITTER_DESC = 'A mood in, a name that works across two languages.';

/** Absolute URL on the deployed site for an app-relative path. */
export function absoluteUrl(path = '/') {
  const clean = String(path).replace(/^\/+/, '');
  return clean ? `${SITE.url}/${clean}` : `${SITE.url}/`;
}

function localizedUrl(lang) {
  const locale = localeOf(lang);
  return absoluteUrl(locale.prefix ? `/${locale.prefix}/` : '/');
}

export function buildSeo(lang) {
  const locale = localeOf(lang);
  const copy = SEO_TEXT[lang] ?? SEO_TEXT.en;
  const title = copy.title;
  const description = copy.description;
  const canonical = localizedUrl(lang);

  const alternates = [
    ...LANGS.map((l) => ({ hreflang: l.hreflang, href: localizedUrl(l.code) })),
    { hreflang: 'x-default', href: localizedUrl('en') },
  ];

  const image = {
    url: absoluteUrl('/og-image.png'),
    width: 1200,
    height: 630,
    type: 'image/png',
    alt: 'Baby Names AI — a mood in, a name that travels across two languages.',
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    url: canonical,
    inLanguage: locale.hreflang,
    name: SITE.name,
    description,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    featureList: [
      'Mood-to-name matching on this device',
      'Meanings and pronunciation for two languages',
      'Names rooted in Chinese, Malay, Tamil, Japanese, Korean, Arabic, Hindi and Spanish traditions',
      'Optional streaming AI curation through your own endpoint',
      'On-device shortlist with copy and share',
      'Twelve UI languages, dark mode and installable PWA',
    ],
  };

  return {
    lang,
    htmlLang: locale.htmlLang,
    dir: locale.dir,
    title,
    description,
    keywords: KEYWORDS,
    author: SITE.author,
    robots: 'index, follow',
    canonical,
    alternates,
    siteName: SITE.author,
    ogLocale: locale.ogLocale,
    ogLocaleAlternates: LANGS.map((l) => l.ogLocale),
    ogDescription: SOCIAL_DESC,
    twitterDescription: TWITTER_DESC,
    image,
    jsonLd,
  };
}
