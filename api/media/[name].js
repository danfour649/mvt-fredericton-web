// In-app-browser media proxy for the 3D preview stack (/bambam/).
//
// Messenger / Facebook / Instagram in-app browsers stall a ~24 MB MP4 about
// halfway through the first play: the CDN serves the static file with a long
// Cache-Control, answers If-None-Match + Range with a 304 carrying no media
// bytes, and answers a multi-range request with the whole object. The WebView
// keeps its first chunk and starves. (Same failure, and same fix, as
// roastrob.ca's /api/hot-or-not/media — see lib/hon-media-proxy.ts there.)
//
// This proxy serves /videos/<name> to those browsers only (the page swaps
// the <source> in for Meta in-app user agents; Safari and Chrome keep the
// direct CDN file). Each response is ONE closed byte range of at most
// SLICE bytes, Cache-Control: private, no-store, with no validator headers,
// so the in-app player keeps refilling instead of stalling.
//
// Pattern credit: roastrob.ca hon-media-proxy (Daniel's own codebase).

const SLICE = 2_000_000; // one response stays well under the in-app ceiling
const NAME_RE = /^[a-z0-9][a-z0-9-]*\.mp4$/i;

function parseRange(header, total) {
  // Returns a closed {start, end} within [0, total-1], or null for a
  // malformed/multi-range header (callers then serve from 0).
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null;
  const [, first, last] = m;
  if (first === '' && last === '') return null;
  if (first === '') {
    const suffix = Math.min(parseInt(last, 10), total);
    return { start: total - suffix, end: total - 1 };
  }
  const start = parseInt(first, 10);
  if (start >= total) return 'unsatisfiable';
  const end = last === '' ? total - 1 : Math.min(parseInt(last, 10), total - 1);
  if (end < start) return null;
  return { start, end };
}

export default async function handler(req, res) {
  const name = (req.query && req.query.name) || '';
  if (!NAME_RE.test(name)) {
    res.status(404).send('Not found');
    return;
  }
  const origin = `https://${req.headers.host}`;
  const fileUrl = `${origin}/videos/${name}`;

  // Total size from the CDN's HEAD (the static file itself, not this route).
  const head = await fetch(fileUrl, { method: 'HEAD' });
  if (!head.ok) {
    res.status(head.status).send('Not found');
    return;
  }
  const total = parseInt(head.headers.get('content-length') || '0', 10);
  if (!total) {
    res.status(502).send('Bad origin response');
    return;
  }

  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, no-store');

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', total);
    res.status(200).end();
    return;
  }

  let range = parseRange(req.headers.range, total);
  if (range === 'unsatisfiable') {
    res.setHeader('Content-Range', `bytes */${total}`);
    res.status(416).end();
    return;
  }
  if (!range) range = { start: 0, end: total - 1 };
  const end = Math.min(range.end, range.start + SLICE - 1);
  const { start } = range;

  const upstream = await fetch(fileUrl, {
    headers: { Range: `bytes=${start}-${end}` },
  });
  if (upstream.status !== 206 && upstream.status !== 200) {
    res.status(502).send('Bad origin response');
    return;
  }
  const body = Buffer.from(await upstream.arrayBuffer());
  // If the origin ignored the Range and sent the whole object, slice locally.
  const slice = upstream.status === 200 ? body.subarray(start, end + 1) : body;

  res.setHeader('Content-Range', `bytes ${start}-${start + slice.length - 1}/${total}`);
  res.setHeader('Content-Length', slice.length);
  res.status(206).end(slice);
}
