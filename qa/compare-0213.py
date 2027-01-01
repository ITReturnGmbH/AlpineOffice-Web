"""Compare the extracted Pages build with an independently rebuilt preview."""
from hashlib import sha256
from pathlib import Path
import sys


def inventory(root):
    if root.is_symlink() or not root.is_dir():
        raise ValueError(f"Expected a web directory at {root}")
    result = {}
    for path in sorted(root.rglob("*")):
        name = path.relative_to(root).as_posix()
        if path.is_symlink() or not name.isprintable() or "\\" in name:
            raise ValueError(f"Invalid entry {name!r}")
        if path.is_dir():
            continue
        if not path.is_file():
            raise ValueError(f"Expected regular file {name!r}")
        result[name] = sha256(path.read_bytes()).hexdigest()
    return result


def digest(files):
    manifest = "".join(f"{files[name]}  {name}\n" for name in sorted(files))
    return sha256(manifest.encode("utf-8")).hexdigest()


def compare(original, preview):
    print(f"::notice title=Original::{len(original)} files, SHA256 {digest(original)}")
    print(f"::notice title=Preview::{len(preview)} files, SHA256 {digest(preview)}")
    changes = sorted(key for key in original.keys() | preview.keys()
                     if original.get(key) != preview.get(key))
    print(f"::notice title=Comparison::{len(changes)} differences")
    for key in changes[:20]:
        print(f"::notice title=Difference::{key.replace('%', '%25')} "
              f"{original.get(key, 'missing')} vs {preview.get(key, 'missing')}")


def verify(files, expected):
    actual = digest(files)
    if actual != expected:
        raise ValueError(f"Unverified 0.2.13 files, got SHA256 {actual}")


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        sys.exit("Usage: compare-0213.py ORIGINAL [PREVIEW]")
    original = inventory(Path(sys.argv[1]))
    verify(original, "766fdacdf85246e75f349efd2feeaf451faa1b73cd9b66e5cf1c3578ac52b0fe")
    print("Verified original 0.2.13 web files")
    if len(sys.argv) == 3:
        compare(original, inventory(Path(sys.argv[2])))
