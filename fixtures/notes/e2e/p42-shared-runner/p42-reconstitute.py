#!/usr/bin/env python3
"""Reconstitute pinned shared P4.2 TEST source into a fresh, owned app.

Inputs are reviewed public source only; this never installs dependencies,
starts a Host/browser, or handles bundles, cookies, or application data.
Failure after publication begins may leave a partial app; never use it as ready.
"""
import hashlib
import os
import stat
import subprocess
import sys
import tempfile
from pathlib import Path

BASE = {
    'p42-server.ts': '851d212c6809722c8950bf3ff85ba5edf5bbd1c26be27ceb8b932beb0dfbd864',
    'p42-browser.tsx': '60efd4bbda794de76ff3b8e4494f62aa95cc43a5c8031547738953599475d0b0',
    'p42.test.ts': 'cb9f67e947eeb33387f2f71a1c08829c897eb69b27ec3535be5913544906701f',
    'attachment.ts': '57a19ccd2866304d4d6331af87703834eae5b69cf5a8466e40fb7617b11ef376',
    'child-asset.ts': 'd600aa31ec39b8015bc11e3b20e30c1e435de618b4e9ea22c9a6daad1ed32d7c',
    'diagnostics.ts': 'dd69913abf8b42df6e8ebdd7651dcae78409e09675c0461879756e7dcb89aaeb',
    'carol-frame.ts': '47cabc94e8685524949274837ae74e4481eea60a7669a86319163c0ee919733d',
    'opaque-ready.ts': '34b8d0fcfbbe5075a62c9c3250681f45017b9eb3242557d7223d169431b9e53f',
    'carol-projection.ts': 'aaa91c3be2ba51f9e00c4e76ede0276d8308cc392c53d5782c4f73c00eab1d0d',
    'p42-custody.ts': '2287afb33dc8703e4b6ef9be2dc4fb9c31ce7aa7f6a14cbcda356489e7050301',
}
COMBINED_PATCH = '43055cc23b218f9e09daf068e2c6365403335ad18e487ae33b2f2c8fe77cc01b'
STARTUP_PATCH = '3b892002a27a5f18f04b07d2fa89b2d990d1fe65de44bdefbcb52b0c051f8523'
RUNNER = 'de19de3710fd9b634746ee6492b457d939dbae20b2ca1d2ea3b507d4a53d1bc1'
LOADER = 'fc2d26d5f07de7151a64431142f84af56f88174bdd2f2d9fb55f3aa8f9404e12'
COMBINED = {
    'e2e/p42-server.ts': '29e0fe81f38558f0cd85b45dc5f8dd31b71e0ffe08ce7ad1743ac86ace5ba306',
    'e2e/attachment.ts': '8862213cefd1f3bb1c90fd8179e8b9dc89e834ed17590c4d49a49f526beca41d',
    'p42.test.ts': '319a80a076edaec870bf5f7f41abe5e154e301f8952d564932a21f7ef2620f1a',
}
FINAL_SERVER = 'dacfce0817ac9eb30ee2293594c1e355acb958e1490d1fb38b18cb44e0d6c6d2'
LIMIT = 1024 * 1024


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def read_pinned(path: Path, expected: str) -> bytes:
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, 'rb') as source:
        info = os.fstat(source.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_size <= 0 or info.st_size > LIMIT:
            raise ValueError('p42-source-invalid')
        data = source.read(LIMIT + 1)
    if len(data) != info.st_size or digest(data) != expected:
        raise ValueError('p42-source-mismatch')
    return data


def apply_patch(directory: Path, patch: bytes) -> None:
    # Do not allow inherited Git worktree/index overrides to redirect writes.
    environment = {key: value for key, value in os.environ.items() if not key.startswith('GIT_')}
    result = subprocess.run(['git', 'apply', '--unidiff-zero', '-'], cwd=directory, env=environment,
                            input=patch, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
    if result.returncode != 0:
        raise ValueError('p42-patch-failed')


def main() -> None:
    if len(sys.argv) != 3 or not all(os.path.isabs(value) for value in sys.argv[1:]):
        raise ValueError('p42-absolute-witness-and-app-required')
    witness, app = map(Path, sys.argv[1:])
    if os.path.realpath(app) != str(app):
        raise ValueError('p42-app-path-not-real')
    own = Path(__file__).resolve().parent
    app_fd = os.open(app, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    e2e_fd = None
    try:
        e2e_fd = os.open('e2e', os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=app_fd)
        for fd in (app_fd, e2e_fd):
            info = os.fstat(fd)
            if info.st_uid != os.geteuid() or stat.S_IMODE(info.st_mode) & 0o077:
                raise ValueError('p42-app-not-exclusively-owned')
        originals = {name: read_pinned(witness / (name + '.template'), expected) for name, expected in BASE.items()}
        combined = read_pinned(witness / 'p42-combined-custody.patch', COMBINED_PATCH)
        startup = read_pinned(own / 'p42-server-startup.patch', STARTUP_PATCH)
        runner = read_pinned(own / 'p42-runner.ts.template', RUNNER)
        loader = read_pinned(own / 'p42-verified-loader.mjs', LOADER)
        with tempfile.TemporaryDirectory(prefix='p42-source-') as path:
            scratch = Path(path)
            (scratch / 'e2e').mkdir()
            for name, data in originals.items():
                target = scratch / name if name == 'p42.test.ts' else scratch / 'e2e' / name
                target.write_bytes(data)
            apply_patch(scratch, combined)
            for name, expected in COMBINED.items():
                if digest((scratch / name).read_bytes()) != expected:
                    raise ValueError('p42-combined-mismatch')
            apply_patch(scratch, startup)
            if digest((scratch / 'e2e/p42-server.ts').read_bytes()) != FINAL_SERVER:
                raise ValueError('p42-startup-mismatch')
            outputs = {name: (scratch / 'e2e' / name).read_bytes() for name in BASE if name != 'p42.test.ts'}
            outputs['p42-runner.ts'] = runner
            outputs['p42-verified-loader.mjs'] = loader
            expected = {**{name: value for name, value in BASE.items() if name != 'p42.test.ts'},
                        'p42-server.ts': FINAL_SERVER, 'attachment.ts': COMBINED['e2e/attachment.ts'],
                        'p42-runner.ts': RUNNER, 'p42-verified-loader.mjs': LOADER}
            if any(digest(data) != expected[name] for name, data in outputs.items()):
                raise ValueError('p42-output-mismatch')
            for name in outputs:
                try:
                    os.stat(name, dir_fd=e2e_fd, follow_symlinks=False)
                except FileNotFoundError:
                    continue
                raise ValueError('p42-target-exists')
            for name, data in outputs.items():
                fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=e2e_fd)
                with os.fdopen(fd, 'wb') as target:
                    if target.write(data) != len(data):
                        raise ValueError('p42-short-write')
                fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW, dir_fd=e2e_fd)
                with os.fdopen(fd, 'rb') as target:
                    if digest(target.read(LIMIT + 1)) != expected[name]:
                        raise ValueError('p42-output-mismatch')
        print('p42-source-reconstituted')
    finally:
        if e2e_fd is not None:
            os.close(e2e_fd)
        os.close(app_fd)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError) as error:
        print(str(error) if isinstance(error, ValueError) else 'p42-reconstitution-io-failed', file=sys.stderr)
        sys.exit(1)
