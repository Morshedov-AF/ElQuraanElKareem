import re, json, time, urllib.request, html, os
from concurrent.futures import ThreadPoolExecutor

BASE = 'https://lib.eshia.ir/10505/1/'
HEADERS = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36'}
OUT = '/tmp/mafatih_raw.json'

def fetch(n, tries=3):
    for attempt in range(tries):
        try:
            req = urllib.request.Request(BASE + str(n), headers=HEADERS)
            with urllib.request.urlopen(req, timeout=30) as r:
                return n, r.read().decode('utf-8', 'replace')
        except Exception as e:
            if attempt == tries - 1:
                raise
            time.sleep(1.5 * (attempt + 1))

def clean(s):
    s = re.sub(r'<br\s*/?>', '\n', s)
    s = re.sub(r'</p\s*>', '\n\n', s)
    s = re.sub(r'<[^>]+>', '', s)
    s = html.unescape(s)
    s = s.replace('\xa0', ' ').replace('\u200f', '').replace('\u200e', '')
    lines = []
    for line in s.split('\n'):
        line = re.sub(r'[ \t\u0640]+', ' ', line).strip()
        if line:
            lines.append(line)
    return '\n'.join(lines)

def parse_page(html_text):
    i = html_text.find('id="book-page-content"')
    if i < 0:
        return ''
    body = html_text[i:]
    # remove quick menu block
    body = re.sub(r'<div class="sticky-menue".*?</div>', ' ', body, flags=re.S)
    # end at closing td of the content: find the last navigation table or just cut at end marker
    body = body.split('<td class="Book_Title"')[0]
    paras = re.findall(r'<p[^>]*>(.*?)</p>', body, re.S)
    texts = [clean(p) for p in paras]
    texts = [t for t in texts if t]
    if not texts:
        return clean(body)
    return '\n\n'.join(texts)

# Parse TOC from page 905
_, toc_html = fetch(905)
i = toc_html.find('<table class="fehresttable"')
j = toc_html.find('</table>', i)
tbl = toc_html[i:j]
rows = re.findall(r'<tr[^>]*>(.*?)</tr>', tbl, re.S)
toc = []
for row in rows:
    m1 = re.search(r'<div class="fehrest1">(.*?)</div>', row, re.S)
    m2 = re.search(r'<div class="fehrest2">(.*?)</div>', row, re.S)
    mpage = re.search(r'class="tdfehrest-shomare-safhe">(\d*)<', row)
    if m1:
        label = re.sub(r'<[^>]+>', '', m1.group(1))
        label = html.unescape(label).strip()
        if label:
            toc.append({'type': 'chapter', 'title': label})
    elif m2:
        inner = m2.group(1)
        mlink = re.search(r'href="/10505/1/(\d+)"', inner)
        label = re.sub(r'<[^>]+>', '', inner)
        label = html.unescape(label).strip()
        if label:
            toc.append({'type': 'entry', 'title': re.sub(r'\s+', ' ', label), 'page': int(mlink.group(1)) if mlink else int(mpage.group(1) or 0)})

print('toc rows', len(toc), 'entries', sum(1 for t in toc if t['type'] == 'entry'))

pages_needed = sorted(set(t['page'] for t in toc if t['type'] == 'entry' and t.get('page')))
max_page = max(pages_needed)
# All pages from min entry page through the last content page before TOC (904)
start_page = min(pages_needed)
end_page = 904
all_pages = list(range(start_page, end_page + 1))
print('fetch pages', start_page, '-', end_page, 'count', len(all_pages))

pages = {}
done = 0
def work(n):
    _, h = fetch(n)
    return n, parse_page(h)

with ThreadPoolExecutor(max_workers=8) as ex:
    for n, text in ex.map(work, all_pages):
        pages[str(n)] = text
        done += 1
        if done % 100 == 0:
            print('done', done, flush=True)
            with open(OUT, 'w', encoding='utf-8') as f:
                json.dump({'toc': toc, 'pages': pages}, f, ensure_ascii=False)

with open(OUT, 'w', encoding='utf-8') as f:
    json.dump({'toc': toc, 'pages': pages}, f, ensure_ascii=False)
print('saved', OUT, 'pages', len(pages))
