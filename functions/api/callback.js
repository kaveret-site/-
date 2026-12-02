// Decap CMS GitHub login, step 2: trade the code for a token and hand it to the CMS window.
// Needs GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET (secret) in Cloudflare Pages environment variables.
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

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookie = (request.headers.get('Cookie') || '').match(/decap_state=([^;]+)/);
  const html = (s, c) => new Response(page(s, c), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  if (!code || !cookie || cookie[1] !== state) return html('error', { message: 'Login state mismatch, please try again.' });
  const r = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'decap-cms-auth' },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code }),
  });
  const data = await r.json();
  if (!data.access_token) return html('error', { message: data.error_description || 'GitHub login failed.' });
  return html('success', { token: data.access_token, provider: 'github' });
}
