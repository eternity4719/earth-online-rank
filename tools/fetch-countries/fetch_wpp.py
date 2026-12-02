"""下载 UN WPP 2024 单岁完整生命表（中方案，男/女/合计 × 1950-2023/2024-2100，共 6 个 .csv.gz，约 1.2 GB）。

用法：
    python -I fetch_wpp.py <输出目录> [--proxy http://127.0.0.1:7890] [--reverse]
    嫌慢可以同时再开一个带 --proxy --reverse 的进程，从最后一段倒着下。

population.un.org 单连接只有几百 KB/s，这里把每个文件切成若干段并发 Range 下载，
每段写成 .partNN，全部到齐后拼接，并用服务器给的 Content-MD5 核对。已完成的文件和段会跳过。
本机实测直连比走代理快，所以默认不走代理。
"""
import base64
import concurrent.futures as cf
import hashlib
import os
import sys
import urllib.request

BASE = 'https://population.un.org/wpp/assets/Excel%20Files/1_Indicator%20(Standard)/CSV_FILES/'
FILES = [f'WPP2024_Life_Table_Complete_Medium_{s}_{p}.csv.gz'
         for s in ('Male', 'Female', 'Both') for p in ('1950-2023', '2024-2100')]
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
SEG = 16 * 1024 * 1024

out = sys.argv[1]
if '--proxy' in sys.argv and sys.argv.index('--proxy') + 1 >= len(sys.argv):
    raise SystemExit('--proxy 后面要跟代理地址，比如 --proxy http://127.0.0.1:7890')
proxy = sys.argv[sys.argv.index('--proxy') + 1] if '--proxy' in sys.argv else None
os.makedirs(out, exist_ok=True)
opener = urllib.request.build_opener(urllib.request.ProxyHandler({'https': proxy, 'http': proxy} if proxy else {}))


def head(name):
    with opener.open(urllib.request.Request(BASE + name, method='HEAD', headers={'User-Agent': UA}), timeout=60) as r:
        return int(r.headers['Content-Length']), r.headers.get('Content-MD5'), r.headers.get('Last-Modified')


def seg(name, k, a, b):
    dst = os.path.join(out, f'{name}.part{k:03d}')
    if os.path.exists(dst) and os.path.getsize(dst) == b - a + 1:
        return
    for attempt in range(5):
        try:
            req = urllib.request.Request(BASE + name, headers={'User-Agent': UA, 'Range': f'bytes={a}-{b}'})
            with opener.open(req, timeout=120) as r:
                data = r.read()
            if len(data) != b - a + 1:
                raise IOError('short read')
            tmp = f'{dst}.{os.getpid()}.tmp'
            open(tmp, 'wb').write(data)
            os.replace(tmp, dst)
            return
        except Exception as e:  # 重试
            print('retry', name, k, attempt, e, file=sys.stderr, flush=True)
    raise IOError(f'{name} 第 {k} 段下载失败')


info = {n: head(n) for n in FILES}
todo = []
for n, (size, md5, lm) in info.items():
    if os.path.exists(os.path.join(out, n)):
        continue
    for k, a in enumerate(range(0, size, SEG)):
        todo.append((n, k, a, min(a + SEG, size) - 1))
if '--reverse' in sys.argv:  # 另开一个进程倒着下，两头一起下更快
    todo.reverse()
print(len(todo), 'segments', file=sys.stderr)
with cf.ThreadPoolExecutor(12) as ex:
    for i, f in enumerate(cf.as_completed([ex.submit(seg, *t) for t in todo]), 1):
        f.result()
        if i % 10 == 0:
            print(i, '/', len(todo), file=sys.stderr, flush=True)

for n, (size, md5, lm) in info.items():
    dst = os.path.join(out, n)
    if os.path.exists(dst):
        continue
    h = hashlib.md5()
    parts = sorted(p for p in os.listdir(out) if p.startswith(n + '.part') and not p.endswith('.tmp'))
    tmp = f'{dst}.{os.getpid()}.tmp'
    with open(tmp, 'wb') as f:
        for p in parts:
            d = open(os.path.join(out, p), 'rb').read()
            h.update(d); f.write(d)
    if os.path.getsize(tmp) != size or (md5 and base64.b64encode(h.digest()).decode() != md5):
        # 坏的分段留着的话，下次重跑会因为大小对而跳过，永远拼出同一个坏文件，所以一起删掉
        for p in parts + [os.path.basename(tmp)]:
            try:
                os.remove(os.path.join(out, p))
            except OSError:
                pass
        raise IOError(f'{n}: 大小或 MD5 不符，分段已删除，重跑会重新下载')
    os.replace(tmp, dst)
    for p in parts:
        # 另一个进程可能同时在拼，删不掉就留给它
        try:
            os.remove(os.path.join(out, p))
        except OSError:
            pass
    print(n, size, 'MD5 ok', lm, file=sys.stderr)
