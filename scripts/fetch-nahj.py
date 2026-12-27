import re, json, time, urllib.request, html, os
from concurrent.futures import ThreadPoolExecutor

BOOK_ID = '10419'
TOC_PAGE = 854
START_PAGE = 5
END_PAGE = 560
BASE = f'https://ar.lib.eshia.ir/{BOOK_ID}/1/'
OUT = 'books-repo/books/nahj/book.json'
HEADERS = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36'}


def fetch(n, tries=3):
    for attempt in range(tries):
        try:
            req = urllib.request.Request(BASE + str(n), headers=HEADERS)
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode('utf-8', 'replace')
        except Exception:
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
        return []
    body = html_text[i:]
    body = re.sub(r'<div class="sticky-menue".*?</div>', ' ', body, flags=re.S)
    body = body.split('<td class="Book_Title"')[0]
    paras = re.findall(r'<p[^>]*>(.*?)</p>', body, re.S)
    texts = [clean(p) for p in paras]
    texts = [t for t in texts if t]
    if not texts:
        marker = body.find('>')
        rest = body[marker + 1:] if marker >= 0 else body
        fallback = clean(rest)
        if not fallback or 'بدون متن' in fallback:
            return []
        return [fallback]
    out = []
    for t in texts:
        for line in t.split('\n\n'):
            line = line.strip()
            if line:
                out.append(line)
    return out


def read_toc():
    toc_html = fetch(TOC_PAGE)
    i = toc_html.find('<table class="fehresttable"')
    j = toc_html.find('</table>', i)
    tbl = toc_html[i:j]
    rows = re.findall(r'<tr[^>]*>(.*?)</tr>', tbl, re.S)
    entries = []
    for row in rows:
        m = re.search(r'<div class="fehrest1">(.*?)</div>', row, re.S)
        if not m:
            continue
        label = html.unescape(re.sub(r'<[^>]+>', '', m.group(1)))
        label = re.sub(r'\s+', ' ', label).strip()
        mlink = re.search(r'href="/' + BOOK_ID + r'/1/(\d+)"', row)
        if label and mlink:
            entries.append((int(mlink.group(1)), label))
    return entries


entries = read_toc()
print('toc entries', len(entries))
by_page = [(p, t) for p, t in entries if START_PAGE <= p <= END_PAGE]
print('entries in range', len(by_page))


def find(title_start):
    for i, (p, t) in enumerate(entries):
        if t.startswith(title_start):
            return i
    raise SystemExit('missing: ' + title_start)


i_sermons = find('١ ـ')
i_letters = find('رسائل أمير المؤمنين')
i_wisdom = find('حكم أمير المؤمنين')
i_appendix = find('فصل')
# rows after the wisdom section that belong to the appendix of unusual words
i_end = next(i for i, (p, t) in enumerate(entries) if t.startswith('تم'))

toc = []
for p, t in entries[:i_sermons]:
    toc.append({'type': 'chapter', 'title': 'المقدمة'})
    break
for p, t in entries[:i_sermons]:
    toc.append({'type': 'entry', 'title': t, 'page': p})

toc.append({'type': 'chapter', 'title': 'الخطب'})
for p, t in entries[i_sermons:i_letters]:
    toc.append({'type': 'entry', 'title': t, 'page': p})

toc.append({'type': 'chapter', 'title': 'الرسائل'})
for p, t in entries[i_letters:i_wisdom]:
    toc.append({'type': 'entry', 'title': t, 'page': p})

toc.append({'type': 'chapter', 'title': 'الحكم والمواعظ'})
for p, t in entries[i_wisdom:i_appendix]:
    toc.append({'type': 'entry', 'title': t, 'page': p})

toc.append({'type': 'chapter', 'title': 'فصل في غريب كلامه'})
for p, t in entries[i_appendix:i_end]:
    if t == 'فصل':
        continue
    toc.append({'type': 'entry', 'title': t, 'page': p})

print('toc rows', len(toc), 'chapters', sum(1 for t in toc if t['type'] == 'chapter'))

all_pages = list(range(START_PAGE, END_PAGE + 1))
pages = {}


def work(n):
    return n, parse_page(fetch(n))


with ThreadPoolExecutor(max_workers=8) as ex:
    for n, paras in ex.map(work, all_pages):
        pages[str(n)] = paras
        if len(pages) % 100 == 0:
            print('done', len(pages), flush=True)

book = {
    'title': 'نهج البلاغة',
    'author': 'الشريف الرضي',
    'source': 'https://ar.lib.eshia.ir/10419/1/ — طبعة دار الكتاب اللبناني (تحقيق د. صبحي الصالح)',
    'startPage': START_PAGE,
    'endPage': END_PAGE,
    'toc': toc,
    'pages': pages,
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(book, f, ensure_ascii=False)
print('saved', OUT, 'pages', len(pages), 'size', os.path.getsize(OUT))
print('empty pages', sum(1 for v in pages.values() if not v))
