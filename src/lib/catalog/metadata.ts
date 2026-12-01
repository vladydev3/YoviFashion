const site = URL.parse(import.meta.env.PUBLIC_SITE_URL ?? '');
export const siteOrigin = site?.protocol === 'https:' && !site.username && !site.password
  && site.pathname === '/' && !site.search && !site.hash ? site.origin : undefined;

export function canonicalUrl(path: string) {
  return siteOrigin ? new URL(path, siteOrigin).href : undefined;
}

export function metaDescription(value: string) {
  return Array.from(value.trim().replace(/\s+/gu, ' ')).slice(0, 160).join('').trimEnd();
}
