import sys, csv, io
# usage: filter.py out.csv maxyear  (reads csv text on stdin)
out, maxyear = sys.argv[1], int(sys.argv[2])
keep = {'900', '156'}
inp = io.TextIOWrapper(sys.stdin.buffer, encoding='utf-8-sig', newline='')
r = csv.reader(inp)
h = next(r)
li, ti, vi = h.index('LocID'), h.index('Time'), h.index('Variant')
n = 0
with open(out, 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f)
    w.writerow(h)
    for row in r:
        if row[li] in keep and row[vi] == 'Medium' and int(row[ti]) <= maxyear:
            w.writerow(row); n += 1
print(out, n, file=sys.stderr)
