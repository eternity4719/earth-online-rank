"""从 WID 批量下载包 wid_all_data.zip 里，用 HTTP Range 只取各国的 data/metadata 两个成员，
流式解压，只留需要的变量，写到本地目录（不进仓库）。

用法：
    python -I fetch_wid.py <输出目录>
    （走代理：设环境变量 HTTPS_PROXY=http://127.0.0.1:7890）

输出：
    <输出目录>/central_directory.json         zip 目录（成员名、压缩/原始大小、CRC32、偏移）
    <输出目录>/WID_countries.csv              原样
    <输出目录>/data/WID_data_XX.filtered.csv  只留 KEEP 里的变量，首列 line = 原 CSV 里的行号（表头为第 1 行）
    <输出目录>/meta/WID_metadata_XX.filtered.csv  只留 KEEP 里的变量
每个成员解压后的 CRC32 都和 zip 目录里的核对，不一致就报错。已经取过的成员跳过（断点续传）。
"""
import concurrent.futures as cf
import csv
import io
import json
import os
import struct
import sys
import urllib.request
import zlib

URL = 'https://wid.world/bulk_download/wid_all_data.zip'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
KEEP = ('tdiinc992j', 'tcainc992j', 'tptinc992j', 'thweal992j', 'xlcusp999i', 'xlcusx999i', 'npopul992i', 'inyixx999i')

out = sys.argv[1]
os.makedirs(os.path.join(out, 'data'), exist_ok=True)
os.makedirs(os.path.join(out, 'meta'), exist_ok=True)

proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
opener = urllib.request.build_opener(urllib.request.ProxyHandler({'https': proxy, 'http': proxy} if proxy else {}))


def get(rng=None):
    req = urllib.request.Request(URL, headers={'User-Agent': UA, **({'Range': f'bytes={rng[0]}-{rng[1]}'} if rng else {})})
    return opener.open(req, timeout=120)


# ---------- 1. zip 目录 ----------
with opener.open(urllib.request.Request(URL, method='HEAD', headers={'User-Agent': UA}), timeout=60) as r:
    size = int(r.headers['Content-Length'])
    lastmod = r.headers.get('Last-Modified')
tail = get((size - 200000, size - 1)).read()
i = tail.rfind(b'PK\x05\x06')
n, cdsize, cdoff = struct.unpack('<HII', tail[i + 10:i + 20])
cd = get((cdoff, cdoff + cdsize - 1)).read()
ents = {}
p = 0
for _ in range(n):
    (sig, vm, vn, fl, meth, t, d, crc, cs, us, fnl, exl, cml, dn, ia, ea, lho) = struct.unpack('<IHHHHHHIIIHHHHHII', cd[p:p + 46])
    assert sig == 0x02014b50
    fn = cd[p + 46:p + 46 + fnl].decode()
    ents[fn] = {'method': meth, 'csize': cs, 'usize': us, 'crc32': crc, 'offset': lho}
    p += 46 + fnl + exl + cml
json.dump({'url': URL, 'content_length': size, 'last_modified': lastmod, 'entries': ents},
          open(os.path.join(out, 'central_directory.json'), 'w', encoding='utf-8'), indent=1)
print('zip', size, lastmod, len(ents), 'entries', file=sys.stderr)


def member_stream(fn):
    """逐块产出成员解压后的字节，结束时核对 CRC32 和长度。"""
    e = ents[fn]
    start = e['offset']
    r = get((start, start + 30 + 1024 + e['csize']))  # 本地头的文件名/扩展字段长度另读
    head = r.read(30)
    sig, _, _, meth, _, _, _, _, _, fnl, exl = struct.unpack('<IHHHHHIIIHH', head)
    assert sig == 0x04034b50, fn
    r.read(fnl + exl)
    left = e['csize']
    dec = zlib.decompressobj(-15) if e['method'] == 8 else None
    crc, total = 0, 0
    while left > 0:
        chunk = r.read(min(1 << 20, left))
        if not chunk:
            raise IOError(f'{fn}: 连接提前断开')
        left -= len(chunk)
        data = dec.decompress(chunk) if dec else chunk
        crc = zlib.crc32(data, crc); total += len(data)
        yield data
    if dec:
        data = dec.flush(); crc = zlib.crc32(data, crc); total += len(data)
        yield data
    r.close()
    if crc != e['crc32'] or total != e['usize']:
        raise IOError(f'{fn}: CRC/长度不符 {crc} {total}')


def fetch_data(code):
    fn = f'WID_data_{code}.csv'
    dst = os.path.join(out, 'data', f'WID_data_{code}.filtered.csv')
    if os.path.exists(dst) or fn not in ents:
        return code, 'skip'
    tmp = dst + '.part'
    with open(tmp, 'w', encoding='utf-8', newline='') as f:
        buf = b''
        ln = 0
        for data in member_stream(fn):
            buf += data
            lines = buf.split(b'\n')
            buf = lines.pop()
            for line in lines:
                ln += 1
                s = line.decode('utf-8').rstrip('\r')
                if ln == 1:
                    f.write('line;' + s + '\n')
                    continue
                parts = s.split(';', 3)
                if len(parts) > 2 and parts[1] in KEEP:
                    f.write(f'{ln};{s}\n')
        if buf.strip():
            ln += 1
            s = buf.decode('utf-8').rstrip('\r')
            parts = s.split(';', 3)
            if len(parts) > 2 and parts[1] in KEEP:
                f.write(f'{ln};{s}\n')
    os.replace(tmp, dst)
    return code, 'ok'


def fetch_meta(code):
    fn = f'WID_metadata_{code}.csv'
    dst = os.path.join(out, 'meta', f'WID_metadata_{code}.filtered.csv')
    if os.path.exists(dst) or fn not in ents:
        return code, 'skip'
    raw = b''.join(member_stream(fn)).decode('utf-8')
    rows = list(csv.reader(io.StringIO(raw, newline=''), delimiter=';'))
    # 先写临时文件再改名：中途被打断不会留下半截文件被下次当成已完成
    tmp = dst + '.part'
    with open(tmp, 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f, delimiter=';')
        w.writerow(rows[0])
        for row in rows[1:]:
            if len(row) > 1 and row[1] in KEEP:
                w.writerow(row)
    os.replace(tmp, dst)
    return code, 'ok'


countries_raw = b''.join(member_stream('WID_countries.csv'))
open(os.path.join(out, 'WID_countries.csv'), 'wb').write(countries_raw)
codes = [r['alpha2'] for r in csv.DictReader(io.StringIO(countries_raw.decode('utf-8')), delimiter=';') if '-' not in r['alpha2']]
print(len(codes), '个两字母代码', file=sys.stderr)

jobs = [(fetch_meta, c) for c in codes] + [(fetch_data, c) for c in codes]
failed = 0
with cf.ThreadPoolExecutor(6) as ex:
    futs = {ex.submit(f, c): (f.__name__, c) for f, c in jobs}
    for k, fu in enumerate(cf.as_completed(futs), 1):
        name, c = futs[fu]
        try:
            print(k, len(jobs), name, *fu.result(), file=sys.stderr, flush=True)
        except Exception as e:  # 失败的下次重跑会补
            failed += 1
            print(k, len(jobs), name, c, 'FAIL', e, file=sys.stderr, flush=True)
if failed:
    print(f'{failed} 个任务失败，重跑一次会补上', file=sys.stderr)
    sys.exit(1)
