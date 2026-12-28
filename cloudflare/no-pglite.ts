/** Stand-in for the embedded database in the Cloudflare build (see next.config.mjs). */
export const types = {} as Record<string, number>;
export class PGlite {
  constructor() {
    throw new Error('The embedded database is not available on Cloudflare');
  }
}
