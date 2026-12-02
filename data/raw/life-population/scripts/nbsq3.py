import json, sys, subprocess, time
# usage: nbsq3.py cid indicatorIdsCSV dts out   -> one curl POST per region, merged
CURL = r"C:\Program Files\Git\mingw64\bin\curl.exe"
cid, ids, dts, out = sys.argv[1:5]
das = json.load(open(r'nbs/das.json', encoding='utf-8'))['data']
rows = []
for d in das:
    body = {"cid": cid, "indicatorIds": ids.split(','), "daCatalogId": "",
            "das": [{"text": d['name_text'], "value": d['name_value']}],
            "showType": "1", "dts": [dts], "rootId": "c4d82af16c3d4f0cb4f09d4af7d5888e"}
    open('nbs/body.json', 'wb').write(json.dumps(body, ensure_ascii=False).encode('utf-8'))
    raw = subprocess.run([CURL, "-s", "--noproxy", "*", "--compressed", "--max-time", "30",
        "-H", "Content-Type: application/json",
        "-H", "Referer: https://data.stats.gov.cn/dg/website/page.html",
        "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "-X", "POST", "https://data.stats.gov.cn/dg/website/publicrelease/web/external/stream/esData",
        "--data-binary", "@nbs/body.json"], capture_output=True).stdout
    try:
        r = json.loads(raw)
    except Exception:
        print('FAIL', d['name_text'], raw[:200], flush=True); time.sleep(3); continue
    for blk in r['data']:
        for v in blk['values']:
            rows.append({"year": blk['code'], "region_code": v['da'], "region": v['da_name'],
                         "indicator": v['i_showname'].strip(), "indicator_id": v['_id'], "unit": v.get('du_name'), "value": v['value']})
    time.sleep(0.3)
json.dump({"query": {"cid": cid, "indicatorIds": ids.split(','), "dts": dts,
           "endpoint": "POST https://data.stats.gov.cn/dg/website/publicrelease/web/external/stream/esData (one request per region)"}, "rows": rows},
          open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(das), len(rows))
