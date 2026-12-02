// Serves the static site, plus the two GitHub login routes Decap CMS needs.
// Needs GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET (as a secret) in the Worker settings.
const page = (status, content) => `<!doctype html><html><body><script>
(function () {
  function receive(e) {
    window.opener.postMessage('authorization:github:${status}:' + JSON.stringify(${JSON.stringify(content)}), e.origin);
    window.removeEventListener('message', receive, false);
  }
  window.addEventListener('message', receive, false);
  window.opener.postMessage('authorizing:github', '*');
})();
</script></body></html>`;

function auth(url, env) {
  const state = crypto.randomUUID();
  const gh = new URL('https://github.com/login/oauth/authorize');
  gh.searchParams.set('client_id', String(env.GITHUB_CLIENT_ID||'').trim());
  gh.searchParams.set('redirect_uri', `${url.origin}/api/callback`);
  gh.searchParams.set('scope', 'repo,user');
  gh.searchParams.set('state', state);
  return new Response(null, {
    status: 302,
    headers: {
      Location: gh.toString(),
      'Set-Cookie': `decap_state=${state}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    },
  });
}

async function callback(request, url, env) {
  const html = (s, c) => new Response(page(s, c), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookie = (request.headers.get('Cookie') || '').match(/decap_state=([^;]+)/);
  if (!code || !cookie || cookie[1] !== state) return html('error', { message: 'Login state mismatch, please try again.' });
  const r = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'decap-cms-auth' },
    body: JSON.stringify({ client_id: String(env.GITHUB_CLIENT_ID||'').trim(), client_secret: String(env.GITHUB_CLIENT_SECRET||'').trim(), code }),
  });
  const data = await r.json();
  if (!data.access_token) return html('error', { message: data.error_description || 'GitHub login failed.' });
  return html('success', { token: data.access_token, provider: 'github' });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/auth') return auth(url, env);
    if (url.pathname === '/api/callback') return callback(request, url, env);
    return env.ASSETS.fetch(request);
  },
};
