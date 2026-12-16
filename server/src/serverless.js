const serverless = require('serverless-http');
const { connectLambda } = require('@netlify/blobs');
const { initDb } = require('./db');
const { createApp } = require('./app');

let cachedHandler = null;
let initPromise = null;

function normalizeNetlifyEvent(event) {
  if (!event || typeof event.path !== 'string') return event;
  const prefix = '/.netlify/functions/api';
  if (event.path === prefix || event.path.startsWith(`${prefix}/`)) {
    const suffix = event.path.slice(prefix.length);
    return {
      ...event,
      path: `/api${suffix || '/'}`,
    };
  }
  return event;
}

async function getHandler() {
  if (cachedHandler) return cachedHandler;
  if (!initPromise) {
    initPromise = (async () => {
      await initDb();
      const app = createApp();
      cachedHandler = serverless(app, {
        binary: ['image/*', 'application/pdf', 'application/octet-stream'],
      });
      return cachedHandler;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function handler(event, context) {
  if (context) {
    context.callbackWaitsForEmptyEventLoop = false;
  }
  if (event && event.blobs) {
    connectLambda(event);
  }
  const fn = await getHandler();
  return fn(normalizeNetlifyEvent(event), context);
}

module.exports = { handler };
