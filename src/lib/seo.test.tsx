import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { usePageMeta, type PageMeta } from './seo';

function MetaProbe(props: PageMeta) {
  usePageMeta(props);
  return null;
}

function metaContent(selector: string): string | null {
  return document.head.querySelector<HTMLMetaElement>(selector)?.content ?? null;
}

afterEach(() => {
  window.history.replaceState({}, '', '/');
});

describe('usePageMeta', () => {
  it('writes a unique title, description, robots directive and canonical URL', () => {
    render(
      <MetaProbe
        title="Complete Blood Count price in Indore"
        description="Compare CBC prices from verified laboratories."
        canonicalPath="/tests/complete-blood-count-cbc"
      />,
    );

    expect(document.title).toBe('Complete Blood Count price in Indore | LabScout');
    expect(metaContent('meta[name="description"]')).toBe(
      'Compare CBC prices from verified laboratories.',
    );
    expect(metaContent('meta[name="robots"]')).toBe('index,follow');
    expect(metaContent('meta[property="og:locale"]')).toBe('en_IN');
    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe(
      new URL('/tests/complete-blood-count-cbc', window.location.origin).toString(),
    );
  });

  it('canonicalises filtered URLs to the path by default', () => {
    window.history.replaceState({}, '', '/tests?q=cbc');
    render(<MetaProbe title="Tests" description="Browse tests." />);

    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe(
      new URL('/tests', window.location.origin).toString(),
    );
  });

  it('supports noindex and removes structured data on unmount', () => {
    const { unmount } = render(
      <MetaProbe
        title="Search results"
        description="Filtered results."
        canonicalPath="/search"
        noindex
        jsonLd={{ '@context': 'https://schema.org', '@type': 'MedicalTest', name: 'CBC' }}
      />,
    );

    expect(metaContent('meta[name="robots"]')).toBe('noindex,nofollow');
    expect(document.head.querySelectorAll('script[data-page-json-ld="true"]')).toHaveLength(1);

    unmount();

    expect(document.head.querySelectorAll('script[data-page-json-ld="true"]')).toHaveLength(0);
  });
});
