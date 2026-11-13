#!/usr/bin/env python3
import json
from pathlib import Path

users = json.loads(Path('/opt/cas-chat/data/users.json').read_text(encoding='utf-8'))
groups_raw = json.loads(Path('/opt/cas-chat/data/groups.json').read_text(encoding='utf-8'))
groups = groups_raw if isinstance(groups_raw, list) else groups_raw.get('groups', [])

hits = []
for k, u in users.items():
    blob = f"{k} {u.get('username','')} {u.get('displayName','')} {u.get('id','')}"
    low = blob.lower()
    if 'teddy' in low or '徐' in blob or '莲' in blob or 'xul' in low or 'admin' == str(u.get('username','')).lower():
        hits.append((k, u))

print('HITS', len(hits))
for k, u in hits:
    uid = u.get('id')
    memberships = []
    for g in groups:
        role = None
        if g.get('leaderId') == uid:
            role = 'leader'
        elif uid in (g.get('deputyIds') or []):
            role = 'deputy'
        elif uid in (g.get('memberIds') or []):
            role = 'member'
        if role:
            memberships.append({'group': g.get('name'), 'gid': g.get('id'), 'role': role})
    pk = str(u.get('publicKey') or '')
    print('---')
    print(json.dumps({
        'key': k,
        'id': uid,
        'username': u.get('username'),
        'displayName': u.get('displayName'),
        'status': u.get('status'),
        'isSuperAdmin': bool(u.get('isSuperAdmin')),
        'pkPrefix': pk[:32],
        'pkLen': len(pk),
        'pendingKey': pk.startswith('pending-') or pk.startswith('super-admin-'),
        'pkUpdated': u.get('publicKeyUpdatedAt'),
        'memberships': memberships,
    }, ensure_ascii=False, indent=2))

# visibility between first two non-admin hits if possible
people = [(k, u) for k, u in hits if not u.get('isSuperAdmin')]
if len(people) >= 2:
    a = people[0][1]
    b = people[1][1]
    print('PAIR', a.get('username'), '<->', b.get('username'))

# Also search exact usernames commonly used
for name in ['teddy', 'Teddy', '徐莲华', '徐莲华1', 'xulianhua']:
    u = users.get(name)
    if u:
        print('DIRECT', name, u.get('id'), u.get('username'), u.get('displayName'))
