#!/usr/bin/env python3
"""Put 徐莲华1 into the same groups as 徐莲华, and disambiguate displayName."""
import json
from pathlib import Path

users_path = Path('/opt/cas-chat/data/users.json')
groups_path = Path('/opt/cas-chat/data/groups.json')
users = json.loads(users_path.read_text(encoding='utf-8'))
groups = json.loads(groups_path.read_text(encoding='utf-8'))
if isinstance(groups, dict):
    groups = groups.get('groups', groups)

xlh = users.get('徐莲华')
xlh1 = users.get('徐莲华1')
if not xlh or not xlh1:
    raise SystemExit('missing 徐莲华 or 徐莲华1')

uid = xlh1['id']
# Mirror memberships of 徐莲华 (member only)
target_gids = set()
for g in groups:
    if g.get('leaderId') == xlh['id']:
        continue
    if uid == g.get('leaderId'):
        continue
    deps = g.get('deputyIds') or []
    mems = g.get('memberIds') or []
    if xlh['id'] in mems or xlh['id'] in deps:
        target_gids.add(g['id'])
    if g.get('leaderId') == xlh['id']:
        pass

added = []
for g in groups:
    if g['id'] not in target_gids:
        continue
    mems = g.setdefault('memberIds', [])
    deps = g.get('deputyIds') or []
    if g.get('leaderId') == uid or uid in deps or uid in mems:
        continue
    mems.append(uid)
    added.append(g.get('name'))

# Disambiguate so Teddy does not confuse two "徐莲华" rows
if xlh1.get('displayName') == '徐莲华':
    xlh1['displayName'] = '徐莲华1'

users['徐莲华1'] = xlh1
users_path.write_text(json.dumps(users, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
# groups file may be list
groups_path.write_text(json.dumps(groups, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('added_to', added)
print('displayName', xlh1.get('displayName'))
print('xlh1_id', uid)
