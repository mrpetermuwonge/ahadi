"""
Bring the newest Ahadi from GitHub to this computer. Started by "Get latest Ahadi.bat" in the Ahadi folder.

    1. Downloads the newest code into ahadi-github.
    2. Copies it into "Ahadi Latest". Your .env.local, local database (.data) and node_modules are never touched.
       A file you edited yourself is first saved in "Ahadi Latest - my edits <date>".
    3. Saves the numbered copy "Ahadi Versions/Ahadi vX.Y" (older version folders stay as they are).
"""
import datetime
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent       # .../Ahadi
REPO = ROOT / 'ahadi-github'
LATEST = ROOT / 'Ahadi Latest'
MARK = LATEST / '.ahadi-synced'                            # the GitHub commit "Ahadi Latest" was last filled from
KEEP = {'.env', '.env.local', '.data', 'node_modules', '.claude', '.git'}
GENERATED = {'CHANGES.md', 'CHANGES.pdf', 'next-env.d.ts', 'tsconfig.tsbuildinfo'}


def git(*args, text=True):
    r = subprocess.run(['git', '-c', 'core.quotepath=off', *args], cwd=REPO, capture_output=True)
    if r.returncode != 0:
        sys.exit(f'\nSTOPPED: git {" ".join(args)} failed. Nothing in "Ahadi Latest" was changed.\n{r.stderr.decode("utf8", "replace")}')
    return r.stdout.decode('utf8').strip() if text else r.stdout


def files_in(commit):
    names = git('ls-tree', '-r', '--name-only', '-z', commit).split('\0')
    return {n for n in names if n and n.split('/')[0] not in KEEP}


def same(a: bytes, b: bytes):
    return a.replace(b'\r\n', b'\n') == b.replace(b'\r\n', b'\n')


def main():
    if git('status', '--porcelain', '--untracked-files=no'):
        sys.exit('\nSTOPPED: files in ahadi-github were edited by hand. Edit in "Ahadi Latest" instead, and undo those edits first.')
    before = git('rev-parse', 'HEAD')
    print('Downloading from GitHub...')
    git('fetch', '--tags', 'origin', 'main')
    git('merge', '--ff-only', 'origin/main')
    new = git('rev-parse', 'HEAD')
    old = MARK.read_text().strip() if MARK.exists() else before
    old_files, new_files = files_in(old), files_in(new)

    edits = ROOT / f'Ahadi Latest - my edits {datetime.datetime.now():%Y-%m-%d %H%M}'
    saved, copied, removed = [], 0, 0
    for name in sorted(old_files | new_files):
        target = LATEST / name
        have = target.read_bytes() if target.is_file() else None
        want = git('show', f'{new}:{name}', text=False) if name in new_files else None
        if have is not None and want is not None and same(have, want):
            continue
        if have is not None and name not in GENERATED:
            original = git('show', f'{old}:{name}', text=False) if name in old_files else None
            if original is None or not same(have, original):
                (edits / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(target, edits / name)
                saved.append(name)
        if want is None:
            if have is not None:
                target.unlink()
                removed += 1
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(want)
            copied += 1
    MARK.write_text(new)

    version = json.loads((LATEST / 'versioning' / 'history.json').read_text(encoding='utf8'))[-1]['version']
    print(f'Ahadi Latest is now v{version} ({copied} files updated, {removed} removed).')
    if saved:
        print(f'\nYou had edited {len(saved)} file(s). Your copies are in "{edits.name}":')
        print('\n'.join(f'  - {n}' for n in saved))
    if (ROOT / 'Ahadi Versions' / f'Ahadi v{version}' / 'code').exists():
        print(f'Ahadi v{version} is already in Ahadi Versions; left as it is.')
    else:
        subprocess.run([sys.executable, str(LATEST / 'versioning' / 'make_version.py')], check=True)
    print('\nDone. To run Ahadi on this computer, first run "npm install" inside Ahadi Latest.')


if __name__ == '__main__':
    main()
