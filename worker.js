// Runnel on Cloudflare Workers: /api/* goes to the leaderboard code, everything else is the game's files.
import { onRequest, sendReminders } from './functions/api/[[path]].js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return onRequest({ request, env, waitUntil: ctx.waitUntil.bind(ctx) });
    return env.ASSETS.fetch(request);
  },
  // every 15 minutes: daily reminders for phones that asked for one
  async scheduled(event, env, ctx) { ctx.waitUntil(sendReminders(env)); }
};
