import { NextResponse } from 'next/server';
import app from '../../../../versioning/app.json';

export const dynamic = 'force-dynamic';

/** What is live now: used by open apps to offer (or require) an update. Never cached, no personal data. */
export function GET() {
  return NextResponse.json(
    { version: process.env.NEXT_PUBLIC_APP_VERSION, build: process.env.NEXT_PUBLIC_BUILD_ID, min: app.min, note: app.note, apk: app.apk },
    { headers: { 'cache-control': 'no-store' } },
  );
}
