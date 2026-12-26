#!/usr/bin/env python3
"""Packs the site for the in-app updater and writes the two manifests it reads.

    python3 scripts/ota.py --site <built site> --out <publish>/ota \
        --apk <app-release.apk> --version 1.2.0 --code 23 --apk-url <url>

site.json  { build, zip, sha256, bytes }   pages to swap in at the next start
app.json   { version, code, url, sha256 }  the APK, when the shell itself changed
"""
import argparse
import hashlib
import json
import pathlib
import shutil
import time
import zipfile

KEEP = 3


def digest(path):
    sha = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 16), b''):
            sha.update(chunk)
    return sha.hexdigest()


SKIP = ('.apk', '.zip')


def files(root):
    for path in sorted(root.rglob('*')):
        if path.is_file() and not path.name.lower().endswith(SKIP):
            yield path, path.relative_to(root).as_posix()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--site', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--apk')
    parser.add_argument('--version')
    parser.add_argument('--code', type=int)
    parser.add_argument('--apk-url')
    args = parser.parse_args()

    site = pathlib.Path(args.site).resolve()
    out = pathlib.Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    if not (site / 'index.html').is_file():
        raise SystemExit(f'{site} has no index.html')

    build = time.strftime('%Y%m%d-%H%M', time.gmtime())
    name = f'site-{build}.zip'
    archive = out / name
    stage = out / 'stage'
    shutil.rmtree(stage, ignore_errors=True)
    stage.mkdir()
    for path, rel in files(site):
        target = stage / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, target)
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zip_file:
        for path, rel in files(stage):
            info = zipfile.ZipInfo(rel, date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zip_file.writestr(info, path.read_bytes())
    shutil.rmtree(stage, ignore_errors=True)

    site_manifest = {
        'build': build,
        'zip': f'ota/{name}',
        'sha256': digest(archive),
        'bytes': archive.stat().st_size,
    }
    (out / 'site.json').write_text(json.dumps(site_manifest, indent=2) + '\n', encoding='utf-8')
    print('site.json', site_manifest)

    if args.apk:
        apk = pathlib.Path(args.apk).resolve()
        app_manifest = {
            'version': args.version or '',
            'code': args.code or 0,
            'url': args.apk_url or apk.name,
            'sha256': digest(apk),
            'bytes': apk.stat().st_size,
        }
        (out / 'app.json').write_text(json.dumps(app_manifest, indent=2) + '\n', encoding='utf-8')
        print('app.json', app_manifest)

    stale = sorted(out.glob('site-*.zip'))[:-KEEP]
    for old in stale:
        old.unlink()
        print('dropped', old.name)


if __name__ == '__main__':
    main()
