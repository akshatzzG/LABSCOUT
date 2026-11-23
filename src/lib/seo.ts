import { useEffect } from 'react';

const SITE_NAME = 'LabScout';

type JsonLd = Record<string, unknown>;

export type PageMeta = {
  /** Page title without the site suffix. */
  title: string;
  description: string;
  /** Canonical path. Defaults to the current location. */
  canonicalPath?: string;
  type?: 'website' | 'article';
  noindex?: boolean;
  jsonLd?: JsonLd | JsonLd[];
};

function setMeta(attribute: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);

  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.append(element);
  }

  element.setAttribute('content', content);
}

function setCanonical(href: string): void {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');

  if (!element) {
    element = document.createElement('link');
    element.rel = 'canonical';
    document.head.append(element);
  }

  element.href = href;
}

/**
 * SPA metadata. Static generation is deferred (ADR-006), but every public page
 * still writes a unique title, description, canonical URL, social card and
 * optional structured data. The canonical URL deliberately drops query strings
 * unless a page passes one explicitly, so filtered search URLs do not compete
 * with each other in an index.
 */
export function usePageMeta({
  title,
  description,
  canonicalPath,
  type = 'website',
  noindex = false,
  jsonLd,
}: PageMeta): void {
  const fullTitle = `${title} | ${SITE_NAME}`;
  const jsonLdText = jsonLd ? JSON.stringify(jsonLd) : null;

  useEffect(() => {
    // Filtered search URLs canonicalise to the bare path unless the page asks
    // for a query explicitly, so variants do not compete in an index.
    const path = canonicalPath ?? window.location.pathname;
    const url = new URL(path, window.location.origin).toString();

    document.title = fullTitle;

    setMeta('name', 'description', description);
    setMeta('name', 'robots', noindex ? 'noindex,nofollow' : 'index,follow');
    setMeta('property', 'og:locale', 'en_IN');
    setMeta('property', 'og:site_name', SITE_NAME);
    setMeta('property', 'og:title', fullTitle);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:type', type);
    setMeta('property', 'og:url', url);
    setMeta('name', 'twitter:card', 'summary');
    setMeta('name', 'twitter:title', fullTitle);
    setMeta('name', 'twitter:description', description);
    setCanonical(url);

    let script: HTMLScriptElement | null = null;

    if (jsonLdText) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.dataset.pageJsonLd = 'true';
      script.textContent = jsonLdText;
      document.head.append(script);
    }

    return () => {
      script?.remove();
    };
  }, [fullTitle, description, canonicalPath, type, noindex, jsonLdText]);
}
