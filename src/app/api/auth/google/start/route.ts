import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { googleAuthUrl } from '@/lib/services/google';
import { APP_URL } from '@/lib/config';

export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    return NextResponse.redirect(await googleAuthUrl(await getDb(), q.get('next'), q.get('shared') === '1'));
  } catch {
    return NextResponse.redirect(`${APP_URL()}/login?error=google_disabled`);
  }
}
