import blog from './generated/blog.json' with { type: 'json' };

const BASE = 'https://kandong.twtools.cc';
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function publishedPosts(now = Date.now()) {
  return blog.posts.filter(post => Date.parse(post.publishAt) <= now);
}

function respond(body, type, request, status = 200) {
  // Do not cache a pre-release 404 or a listing across a publication boundary.
  return new Response(request.method === 'HEAD' ? null : body, {
    status,
    headers: {'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', ...(status === 404 ? {'X-Robots-Tag':'noindex'} : {})},
  });
}

export async function handleRequest(request, env, now = Date.now()) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', {status:405, headers:{Allow:'GET, HEAD'}});
  const url = new URL(request.url);
  let path;
  try { path = decodeURIComponent(url.pathname).replace(/\/{2,}/g, '/'); }
  catch { return new Response('Bad request', {status:400}); }
  const posts = publishedPosts(now);
  if (path === '/blog' || path === '/blog/index.html') {
    return new Response(null, {status:308, headers:{Location:'/blog/', 'Cache-Control':'no-store'}});
  }
  if (path === '/blog/') {
    const cards = posts.length ? posts.slice().reverse().map(post =>
      `<a class="card" href="${post.path}"><time datetime="${post.publishAt}">${post.publishAt.slice(0,10)}</time><h2>${escape(post.title)}</h2><p>${escape(post.description)}</p><span class="more">閱讀全文 →</span></a>`).join('') :
      '<p class="lead">第一篇文章將於 2026 年 12 月 4 日上午 10:00（台北時間）公開。先從<a href="/articles/">字幕指南</a>開始，也可以直接看<a href="/guide/">圖文教學</a>。</p>';
    return respond(blog.index.replace('<!-- published-posts -->', cards), 'text/html', request);
  }
  if (path.startsWith('/blog/')) {
    const normalized = path.replace(/\/index\.html$/, '/').replace(/\/?$/, '/');
    const post = posts.find(p => p.path === normalized);
    if (!post) return respond('<!doctype html><html lang="zh-Hant-TW"><meta name="viewport" content="width=device-width,initial-scale=1"><title>找不到文章｜看懂</title><h1>找不到文章</h1><p><a href="/blog/">回看懂部落格</a></p></html>', 'text/html', request, 404);
    if (path !== post.path) return new Response(null, {status:308, headers:{Location:post.path, 'Cache-Control':'no-store'}});
    return respond(post.html, 'text/html', request);
  }
  if (path === '/sitemap.xml' || path === '/llms.txt') {
    const asset = await env.ASSETS.fetch(new Request(BASE + path));
    if (!asset.ok) return asset;
    let body = await asset.text();
    if (path === '/sitemap.xml') {
      const latest = posts.at(-1);
      if (latest) body = body.replace(/(<loc>https:\/\/kandong\.twtools\.cc\/blog\/<\/loc><lastmod>)[^<]*(<\/lastmod>)/, (_, start, end) => start + latest.publishAt + end);
      body = body.replace('</urlset>', posts.map(post => `<url><loc>${BASE}${post.path}</loc><lastmod>${post.publishAt}</lastmod></url>\n`).join('') + '</urlset>');
    } else {
      body += '\n## 已發布部落格文章\n' + posts.map(post => `- [${post.title}](${BASE}${post.path})：${post.description}\n`).join('');
    }
    return respond(body, path.endsWith('.xml') ? 'application/xml' : 'text/plain', request);
  }
  return env.ASSETS.fetch(request);
}

// Cloudflare passes ExecutionContext as the third argument; never treat it as time.
export default { fetch(request, env) { return handleRequest(request, env); } };
