#!/usr/bin/env python3
"""Fetch a checksum-pinned upstream archive and extract only audited extensions."""
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import urllib.request
import zipfile

inventory = json.loads(Path(__file__).with_name('extension-inventory.json').read_text())
output = Path(sys.argv[1])
output.mkdir(parents=True, exist_ok=True)
with urllib.request.urlopen(inventory['source'], timeout=120) as response:
    blob = response.read()
assert hashlib.sha256(blob).hexdigest() == inventory['sha256'], 'Upstream archive checksum mismatch'
with tarfile.open(fileobj=io.BytesIO(blob)) as archive:
    for extension in inventory['extensions']:
        vsix = archive.extractfile(extension['archive']).read()
        assert hashlib.sha256(vsix).hexdigest() == extension['sha256'], 'VSIX checksum mismatch'
        target = output / extension['id']
        with zipfile.ZipFile(io.BytesIO(vsix)) as package:
            for member in package.infolist():
                if not member.filename.startswith('extension/') or member.is_dir():
                    continue
                relative = Path(member.filename).relative_to('extension')
                assert not relative.is_absolute() and '..' not in relative.parts
                destination = target / relative
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(package.read(member))
            manifest = json.loads((target / 'package.json').read_text())
            assert manifest['version'] == extension['version']
            assert 'MIT License' in (target / 'LICENSE-vscode.txt').read_text()
        print(json.dumps({'id': extension['id'], 'version': extension['version'], 'sha256': extension['sha256']}))
