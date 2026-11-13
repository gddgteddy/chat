#!/usr/bin/env python3
"""Replicate store.listVisibleUserIds / canSee for Teddy <-> 徐莲华 / 徐莲华1."""
import json
from pathlib import Path

users = json.loads(Path('/opt/cas-chat/data/users.json').read_text(encoding='utf-8'))
groups_raw = json.loads(Path('/opt/cas-chat/data/groups.json').read_text(encoding='utf-8'))
groups = groups_raw if isinstance(groups_raw, list) else groups_raw.get('groups', [])
by_id = {u['id']: u for u in users.values()}

def deputy_ids(g):
    return list(g.get('deputyIds') or [])

def role_in_group(g, uid):
    if g.get('leaderId') == uid:
        return 'leader'
    if uid in deputy_ids(g):
        return 'deputy'
    if uid in (g.get('memberIds') or []):
        return 'member'
    return None

def memberships(uid):
    out = []
    for g in groups:
        r = role_in_group(g, uid)
        if r:
            out.append((g, r))
    return out

def list_visible(viewer_id):
    viewer = by_id.get(viewer_id)
    if not viewer or (viewer.get('status') or 'approved') != 'approved':
        return set()
    if viewer.get('isSuperAdmin'):
        return {u['id'] for u in by_id.values() if u['id'] != viewer_id and (u.get('status') or 'approved') == 'approved'}
    ids = set()
    for u in by_id.values():
        if u.get('isSuperAdmin') and u['id'] != viewer_id and (u.get('status') or 'approved') == 'approved':
            ids.add(u['id'])
    mem = memberships(viewer_id)
    if not mem:
        return ids
    for g, role in mem:
        deps = deputy_ids(g)
        if role == 'leader':
            ids.update(g.get('memberIds') or [])
            ids.update(deps)
            for other in groups:
                if other.get('leaderId') and other['leaderId'] != viewer_id:
                    ids.add(other['leaderId'])
        elif role == 'deputy':
            if g.get('leaderId'):
                ids.add(g['leaderId'])
            ids.update(g.get('memberIds') or [])
            for d in deps:
                if d != viewer_id:
                    ids.add(d)
        else:
            if g.get('leaderId'):
                ids.add(g['leaderId'])
            ids.update(deps)
    ids.discard(viewer_id)
    for i in list(ids):
        u = by_id.get(i)
        if not u or (u.get('status') or 'approved') != 'approved':
            ids.discard(i)
    return ids

def can_see(a, b):
    va, vb = by_id.get(a), by_id.get(b)
    if not va or not vb:
        return False
    if va.get('isSuperAdmin') or vb.get('isSuperAdmin'):
        return True
    return b in list_visible(a)

teddy = by_id['bN_yfWyBe0Du']
xlh = by_id['rSaD8pImu34k']
xlh1 = by_id['hjCeDI2pHkS8']

pairs = [
    ('Teddy', teddy['id'], '徐莲华', xlh['id']),
    ('Teddy', teddy['id'], '徐莲华1', xlh1['id']),
    ('徐莲华', xlh['id'], 'Teddy', teddy['id']),
    ('徐莲华1', xlh1['id'], 'Teddy', teddy['id']),
]
for an, aid, bn, bid in pairs:
    print(f'{an} -> {bn}: canSee={can_see(aid, bid)}')

print('徐莲华1 memberships', memberships(xlh1['id']))
print('徐莲华 memberships', [(g['name'], r) for g, r in memberships(xlh['id'])])
print('Teddy memberships', [(g['name'], r) for g, r in memberships(teddy['id'])])

# recent message meta
act = Path('/opt/cas-chat/data/activity.json')
if act.exists():
    data = json.loads(act.read_text(encoding='utf-8'))
    msgs = data.get('messages') or data.get('messageMeta') or data
    if isinstance(msgs, dict):
        msgs = msgs.get('items') or list(msgs.values())
    if isinstance(msgs, list):
        recent = msgs[-30:] if len(msgs) > 30 else msgs
        print('activity type', type(data).__name__, 'msgs', len(msgs) if isinstance(msgs, list) else '?')
        for m in recent:
            if not isinstance(m, dict):
                continue
            fr, to = m.get('from'), m.get('to')
            if {fr, to} & {teddy['id'], xlh['id'], xlh1['id']}:
                print(json.dumps(m, ensure_ascii=False)[:300])
