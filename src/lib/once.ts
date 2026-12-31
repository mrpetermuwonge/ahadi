import { cache } from 'react';
import { getDb } from './db';
import { publicEvent } from './services/events';
import { todoCount } from './services/messageTasks';

/** Asked by both a layout and its page, or by a page and its link preview: the database is asked once per visit. */
export const publicEventOnce = cache(async (slug: string) => publicEvent(await getDb(), slug));
export const todoCountOnce = cache(async (eventId: string, userId: string, role: string) => todoCount(await getDb(), eventId, userId, role));
