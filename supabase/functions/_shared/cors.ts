export function getCorsHeaders(req: Request): Record<string, string> {
  const configured = Deno.env.get('ALLOWED_ORIGIN')?.trim();
  const requestOrigin = req.headers.get('origin') ?? '';

  let allowOrigin = '*';
  if (configured && configured !== '*') {
    const allowed = configured
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    allowOrigin = allowed.includes(requestOrigin) ? requestOrigin : allowed[0] ?? '';
  } else if (requestOrigin) {
    allowOrigin = requestOrigin;
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function handleCors(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: getCorsHeaders(req) });
  }
  return null;
}
