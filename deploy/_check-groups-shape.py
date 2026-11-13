#!/usr/bin/env python3
import json
from pathlib import Path
g = json.loads(Path('/opt/cas-chat/data/groups.json').read_text(encoding='utf-8'))
print(type(g).__name__)
if isinstance(g, dict):
    print('keys', list(g.keys())[:5])
else:
    print('list_len', len(g))
