import sys
def edit(p, pairs):
    s = open(p).read()
    for a, b in pairs:
        if a not in s: print('MISSING in', p, ':', a[:80]); continue
        s = s.replace(a, b)
    open(p, 'w').write(s)
