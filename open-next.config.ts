import { defineCloudflareConfig } from '@opennextjs/cloudflare';

export default {
  // Every page is rendered per request, so no page cache is needed.
  ...defineCloudflareConfig(),
  // Not `npm run build`: on Cloudflare that script starts this very build (see scripts/build.mjs).
  buildCommand: 'npx next build',
};
