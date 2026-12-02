import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import worker, {handleRequest, publishedPosts} from '../worker.mjs';
import blog from '../generated/blog.json' with {type:'json'};

const root = path.resolve(import.meta.dirname, '../public');
const env = {ASSETS: {async fetch(request) {
  const pathname = new URL(request.url).pathname;
  try {return new Response(await fs.readFile(path.join(root, pathname)), {status:200});}
  catch {return new Response('Not found', {status:404});}
}}};
const get = (pathname, now, method='GET', headers={}) => handleRequest(new Request('https://kandong.twtools.cc'+pathname, {method, headers}), env, now);
assert.equal(blog.posts.length, 6, 'This batch must contain all six reviewed posts');
const dates = ['04','08','11','15','18','22'].map(d=>`2026-12-${d}T10:00:00+08:00`);
assert.deepEqual(blog.posts.map(p=>p.publishAt), dates);
const checks = [];
for (let i=0; i<blog.posts.length; i++) {
  const post = blog.posts[i];
  const boundary = Date.parse(post.publishAt);
  assert.ok(post.cjkBodyCount >= 3000);
  assert.equal(publishedPosts(boundary-1).length, i);
  assert.equal(publishedPosts(boundary).length, i+1);
  for (const now of [boundary-1, boundary, boundary+1]) {
    const visible = blog.posts.filter(p=>Date.parse(p.publishAt)<=now);
    for (const resource of ['/blog/','/sitemap.xml','/llms.txt']) {
      const response = await get(resource, now);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const text = await response.text();
      if (resource === '/sitemap.xml') {
        const expectedLastmod = visible.at(-1)?.publishAt || '2026-12-03';
        assert.ok(text.includes('<loc>https://kandong.twtools.cc/blog/</loc><lastmod>' + expectedLastmod + '</lastmod>'), 'Blog index lastmod follows published articles only');
      }
      for (const p of blog.posts) {
        assert.equal(text.includes(p.path), visible.includes(p), `${resource}, ${p.slug}, ${new Date(now).toISOString()}`);
        if (!visible.includes(p)) assert.ok(!text.includes(p.title), 'No future titles in discovery resources');
      }
    }
    for (const p of blog.posts) {
      const allowed = visible.includes(p);
      for (const suffix of ['', '?preview=1', '?now=2099-01-01']) {
        const response = await get(p.path+suffix, now);
        assert.equal(response.status, allowed ? 200 : 404);
        assert.equal(response.headers.get('cache-control'),'no-store');
        if (!allowed) assert.ok(!(await response.text()).includes(p.title));
      }
      for (const alias of [p.path+'index.html', p.path.slice(0,-1)]) {
        const response = await get(alias, now);
        assert.equal(response.status, allowed ? 308 : 404);
      }
      const head = await get(p.path, now, 'HEAD');
      assert.equal(head.status, allowed ? 200 : 404);
      assert.equal(await head.text(), '');
    }
    checks.push({at:new Date(now).toISOString(),visible:visible.map(p=>p.path)});
  }
  const after404 = await get(post.path, boundary, 'GET', {'If-None-Match':'"old404"','If-Modified-Since':new Date(boundary-1000).toUTCString()});
  assert.equal(after404.status,200,'A pre-release cached miss cannot block publication');
}
const epoch=Date.parse('2026-12-03T10:00:00+08:00');
for (const post of blog.posts) {
  const slug=post.slug;
  for (const pathname of [`/%62log/${slug}/`, `/blog%2f${slug}/`, `/blog//${slug}/`, `/blog/${slug}%2f`, `/blog/${slug.toUpperCase()}/`, `/BLOG/${slug}/`]) {
    const response=await get(pathname,epoch);
    assert.equal(response.status,404,`No future body through ${pathname}`);
    assert.ok(!(await response.text()).includes(post.title));
  }
}

for(const p of ['/generated/blog.json','/content/blog/local-vs-cloud-subtitle-translation.json','/worker.mjs']) {
  assert.equal((await get(p,epoch)).status,404,'Bundled source must not be a public asset');
}
assert.equal((await get('/blog/',epoch,'POST')).status,405);
assert.equal((await get('/blog/index.html',epoch)).headers.get('location'),'/blog/');
// Exercise the actual platform signature, including the ExecutionContext argument.
const originalNow=Date.now;
try {
  Date.now=()=>Date.parse('2026-12-23T10:00:00+08:00');
  assert.equal((await worker.fetch(new Request('https://kandong.twtools.cc'+blog.posts[0].path),env,{})).status,200);
} finally {Date.now=originalNow;}
console.log(JSON.stringify({pass:true,posts:6,boundaries:checks,cachePolicy:'no-store'},null,2));
