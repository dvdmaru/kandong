"""Compile reviewed blog sources for server-side publication by Taipei time."""
from pathlib import Path
import html
import json
import re
from datetime import datetime


def build_blog(render, public, base, download, band, button):
    root = public.parent
    posts = []
    cta = band('用自己的影片試一次', '先完成設定，再依字幕狀況選擇做法。',
               [button('/guide/', '看圖文教學'), button(download, '下載看懂最新版', light=True),
                button('/blog/', '回部落格', light=True)])
    index_cta = band('用自己的影片試一次', '先完成設定，再依字幕狀況選擇做法。',
                     [button('/guide/', '看圖文教學'), button(download, '下載看懂最新版', light=True)])
    for source in sorted((root / 'content' / 'blog').glob('*.json')):
        post = json.loads(source.read_text())
        assert re.fullmatch(r'[a-z0-9-]+', post['slug']), source
        stamp = datetime.fromisoformat(post['publishAt'])
        assert post['publishAt'].endswith('+08:00')
        assert stamp.weekday() in (1, 4) and (stamp.hour, stamp.minute, stamp.second) == (10, 0, 0)
        # Count body only; FAQ, headings, navigation and sources cannot pad length.
        body_text = re.sub(r'<h[1-6]\b[^>]*>.*?</h[1-6]>', '', post['body'], flags=re.S)
        body_text = html.unescape(re.sub(r'<[^>]*>', '', body_text))
        count = len(re.findall(r'[一-鿿]', body_text))
        assert count >= 3000, (source, count)
        path = '/blog/' + post['slug'] + '/'
        faq = [(f'faq-{i}', q['question'], '<p>' + html.escape(q['answer']) + '</p>')
               for i, q in enumerate(post.get('faq', []), 1)]
        faq_html = '<section class="blog-faq"><h2>常見問題</h2>' + ''.join(
            f'<section class="faq-item" id="{i}"><h3>{html.escape(q)}</h3><div class="faq-answer">{a}</div></section>'
            for i, q, a in faq) + '</section>' if faq else ''
        source_html = '<section class="sources"><h2>資料來源</h2><ul>' + ''.join(
            f'<li><a href="{html.escape(s["url"], quote=True)}">{html.escape(s["label"])}</a></li>'
            for s in post['sources']) + '</ul></section>'
        cover = f'/img/blog/{post["slug"]}.png'
        visual = f'<figure class="blog-cover"><img src="{cover}" width="1200" height="630" alt="{html.escape(post["coverAlt"], quote=True)}"><figcaption>看懂原創示意圖</figcaption></figure>'
        document = render(path, post['title'], post['description'], html.escape(post['answer']),
                          visual + post['body'] + faq_html + source_html, article=True, faq=faq,
                          published=post['publishAt'], image_path=cover, write=False,
                          eyebrow=f'<a href="/blog/">看懂部落格</a>　／　<time datetime="{post["publishAt"]}">{stamp:%Y-%m-%d} 10:00（台北）</time>',
                          after=cta)
        posts.append({k: post[k] for k in ['slug', 'title', 'description', 'publishAt']} |
                     {'path': path, 'html': document, 'cjkBodyCount': count, 'cover': cover})
    assert len({p['slug'] for p in posts}) == len(posts)
    posts.sort(key=lambda p: p['publishAt'])
    listing = render('/blog/', '看懂部落格：影片字幕、模型與翻譯品質',
                     '本機與雲端翻譯怎麼選、字幕格式與同步怎麼處理，以及語音辨識、譯文快取與人名校對的深入指南。',
                     '已有文字字幕就從字幕開始；沒有文字字幕才需要聽寫。看懂部落格把模型、字幕與譯文品質的問題拆開說，幫你找到適合手邊影片的做法。',
                     '<div class="blog-list"><!-- published-posts --></div>', width='wide',
                     eyebrow='看懂部落格', after=index_cta, write=False)
    output = root / 'generated'
    output.mkdir(exist_ok=True)
    (output / 'blog.json').write_text(json.dumps({'posts': posts, 'index': listing}, ensure_ascii=False, indent=2) + '\n')
    print(f'Built blog bundle: {len(posts)} scheduled posts; body CJK counts {[p["cjkBodyCount"] for p in posts]}')
