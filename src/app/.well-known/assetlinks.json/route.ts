import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Tells Android that the Ahadi app belongs to this website, so it opens without an address bar.
 * ANDROID_CERT_SHA256: the fingerprint of the signing key (public information; the key itself never comes near here).
 */
export function GET() {
  const prints = (process.env.ANDROID_CERT_SHA256 || '').split(',').map((s) => s.trim().toUpperCase()).filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
  const body = prints.length ? [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: process.env.ANDROID_PACKAGE || 'com.ahadipledges.app', sha256_cert_fingerprints: prints },
  }] : [];
  return NextResponse.json(body, { headers: { 'cache-control': 'public, max-age=3600' } });
}
