/** Makes the app icons in public/icons from public/icon.svg. Run again only if the logo changes: node scripts/icons.mjs */
import fs from 'node:fs';
import sharp from 'sharp';

const svg = fs.readFileSync('public/icon.svg', 'utf8');
const inner = svg.replace(/<svg[^>]*>|<\/svg>/g, '');
const glyph = inner.replace(/<rect[^>]*\/>/, '');
// Android cuts maskable icons into circles and other shapes, and iPhones round the corners themselves:
// full background, logo inside the safe middle.
const full = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0D5C54"/><g transform="translate(256 256) scale(${scale}) translate(-256 -240)">${glyph}</g></svg>`;
const out = (name, source, size) => sharp(Buffer.from(source), { density: 300 }).resize(size, size).png({ compressionLevel: 9, palette: true }).toFile(`public/icons/${name}`);

await out('icon-192.png', svg, 192);
await out('icon-512.png', svg, 512);
await out('maskable-192.png', full(0.8), 192);
await out('maskable-512.png', full(0.8), 512);
await out('apple-touch-icon.png', full(0.95), 180);
console.log('Icons written to public/icons');
