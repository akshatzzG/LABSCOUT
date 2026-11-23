#!/usr/bin/env node
/**
 * Regenerate public/sitemap.xml.
 *
 * The committed sitemap lists the stable public routes. This script adds every
 * active canonical test and verified laboratory, using the same public read
 * models as the site. It needs the public Supabase URL and anon key only — never
 * a service-role key.
 *
 *   SITE_URL=https://labscout.in \
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... \
 *   npm run sitemap:generate
 *
 * Without Supabase credentials it rewrites the static entries, which is useful
 * for checking the file format locally.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { createClient } from '@supabase/supabase-js';

const root = resolve(import.meta.dirname, '..');

function loadEnvFile(path) {
  try {
    const text = readFileSync(path, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (process.env[key] !== undefined) continue;
      process.env[key] = rawValue.replace(/^['"]|['"]$/g, '');
    }
  } catch {
    // No .env.local is fine; the environment can supply everything.
  }
}

loadEnvFile(resolve(root, '.env.local'));

const siteUrl = (process.env.SITE_URL ?? 'https://labscout.in').replace(/\/+$/, '');
const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;

const lastmod = new Date().toISOString().slice(0, 10);

const STATIC_ROUTES = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/tests', changefreq: 'weekly', priority: '0.9' },
  { path: '/laboratories', changefreq: 'weekly', priority: '0.9' },
  { path: '/how-it-works', changefreq: 'monthly', priority: '0.6' },
  { path: '/about', changefreq: 'monthly', priority: '0.5' },
  { path: '/contact', changefreq: 'monthly', priority: '0.5' },
  { path: '/terms', changefreq: 'yearly', priority: '0.3' },
  { path: '/privacy', changefreq: 'yearly', priority: '0.3' },
];

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function urlEntry(path, changefreq = 'weekly', priority = '0.7') {
  return [
    '  <url>',
    `    <loc>${escapeXml(`${siteUrl}${path}`)}</loc>`,
    `    <lastmod>${lastmod}</lastmod>`,
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
    '  </url>',
  ].join('\n');
}

async function dynamicRoutes() {
  if (!supabaseUrl || !supabaseKey) {
    console.warn('No Supabase credentials found; writing static routes only.');
    return [];
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [tests, laboratories] = await Promise.all([
    supabase.from('v_public_test_summaries').select('test_slug').order('test_name'),
    supabase.from('v_public_laboratory_cards').select('slug').order('name'),
  ]);

  if (tests.error) throw new Error(`Test sitemap query failed: ${tests.error.message}`);
  if (laboratories.error) {
    throw new Error(`Laboratory sitemap query failed: ${laboratories.error.message}`);
  }

  return [
    ...(tests.data ?? []).map((row) => ({
      path: `/tests/${row.test_slug}`,
      changefreq: 'weekly',
      priority: '0.8',
    })),
    ...(laboratories.data ?? []).map((row) => ({
      path: `/laboratories/${row.slug}`,
      changefreq: 'weekly',
      priority: '0.8',
    })),
  ];
}

const routes = [...STATIC_ROUTES, ...(await dynamicRoutes())];
const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...routes.map((route) => urlEntry(route.path, route.changefreq, route.priority)),
  '</urlset>',
  '',
].join('\n');

writeFileSync(resolve(root, 'public/sitemap.xml'), xml, 'utf8');
console.log(`Wrote ${routes.length} URLs to public/sitemap.xml for ${siteUrl}.`);
