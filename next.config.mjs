import fs from 'node:fs';

// The version people see comes from the version list; the build id changes with every deployment, so an open app can
// tell that a newer one is out. Both are fixed at build time.
const history = JSON.parse(fs.readFileSync(new URL('./versioning/history.json', import.meta.url), 'utf8'));
const appVersion = history.at(-1).version;
// Kept in the environment so that every process of one build agrees on it.
process.env.AHADI_BUILD_ID ??= (process.env.WORKERS_CI_COMMIT_SHA || '').slice(0, 10) || Date.now().toString(36);
const buildId = process.env.AHADI_BUILD_ID;

// Set on Cloudflare's build servers.
const forWorkers = process.env.WORKERS_CI === '1';
const isProd = process.env.NODE_ENV === 'production';

/**
 * Content Security Policy: the browser only runs scripts, styles and images from Ahadi itself, never inside
 * another site's frame. 'unsafe-inline' is needed for Next.js's own bootstrap scripts; 'unsafe-eval' only in
 * development (hot reload). Payment pages of providers open as a full redirect, which CSP does not restrict.
 */
const csp = [
  "default-src 'self'",
  // challenges.cloudflare.com is Turnstile, the check for bots.
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${isProd ? '' : " 'unsafe-eval'"}`,
  'frame-src https://challenges.cloudflare.com',
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isProd ? ['upgrade-insecure-requests'] : []),
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The browser tests run a second copy of the app with its own build folder (see scripts/e2e.mjs).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  env: { NEXT_PUBLIC_APP_VERSION: appVersion, NEXT_PUBLIC_BUILD_ID: buildId },
  reactStrictMode: true,
  poweredByHeader: false,
  // These run only on the server and must not be bundled.
  serverExternalPackages: [...(forWorkers ? [] : ['@electric-sql/pglite']), 'pg', 'exceljs', 'pdf-lib', 'qrcode'],
  // The embedded database is never used on Cloudflare; leaving it out keeps the Worker under the size limit.
  turbopack: forWorkers ? { resolveAlias: { '@electric-sql/pglite': './cloudflare/no-pglite.ts' } } : {},
  async headers() {
    const privateLink = [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ];
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          // Browsers remember to use HTTPS only (production, served over HTTPS).
          ...(isProd ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }] : []),
        ],
      },
      // Pages opened with a private link: never tell another site the address, never show up in a search.
      ...['/p/:path*', '/c/:path*', '/join/:path*', '/login', '/signup'].map((source) => ({ source, headers: privateLink })),
    ];
  },
};

export default nextConfig;
