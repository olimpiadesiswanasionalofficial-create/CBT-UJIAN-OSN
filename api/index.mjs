import { app, normalizeVercelApiUrl } from '../dist/app/server/server.mjs';

// Disable Vercel's built-in body parser so Express handles raw JSON / form / text streams directly.
export const config = {
  api: {
    bodyParser: false,
  },
};

export default function handler(req, res) {
  req.url = normalizeVercelApiUrl(req.url);
  return app(req, res);
}
