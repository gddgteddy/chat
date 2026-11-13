#!/usr/bin/env python3
import json, os
from pathlib import Path

teddy = 'bN_yfWyBe0Du'
xlh = 'rSaD8pImu34k'
xlh1 = 'hjCeDI2pHkS8'
ids = {teddy, xlh, xlh1}
names = {teddy: 'Teddy', xlh: '徐莲华', xlh1: '徐莲华1'}

raw = Path('/opt/cas-chat/data/activity.json').read_text(encoding='utf-8')
data = json.loads(raw)
items = data if isinstance(data, list) else []
print('activity_len', len(items))
matched = 0
for m in items[-300:]:
    if not isinstance(m, dict):
        continue
    fr, to = m.get('from'), m.get('to')
    if {fr, to} & ids:
        matched += 1
        print(m.get('createdAt'), names.get(fr, fr), '->', names.get(to, to), m.get('kind'), 'chars', m.get('charCount'))
print('matched', matched)

for uid, name in [(teddy, 'Teddy'), (xlh, '徐莲华'), (xlh1, '徐莲华1')]:
    p = Path(f'/opt/cas-chat/data/inbox/{uid}.json')
    if not p.exists():
        print(name, 'inbox missing')
        continue
    box = json.loads(p.read_text(encoding='utf-8'))
    if isinstance(box, dict):
        box = box.get('messages') or box.get('items') or []
    print(name, 'inbox', len(box))
    for m in box[-5:]:
        print(' ', m.get('createdAt'), names.get(m.get('from'), m.get('from')), '->', names.get(m.get('to'), m.get('to')), 'outbox', m.get('outbox'), 'v', m.get('v'))

# keywords
kw = Path('/opt/cas-chat/data/settings.json')
if kw.exists():
    s = json.loads(kw.read_text(encoding='utf-8'))
    print('keywords', (s.get('keywords') or [])[:20], 'count', len(s.get('keywords') or []))
