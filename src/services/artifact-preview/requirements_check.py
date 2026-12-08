"""Which of the named packages can this interpreter find?  (AI-Hydro Studio package check.)

Run by the extension as ``python requirements_check.py name [name ...]``, started the same way as the kernel.  It only looks: for each name it asks
the installed-distribution metadata, then whether a top-level module of that name exists on ``sys.path``.  It never
imports a package (``find_spec`` of a name without a dot reads the path, it does not run the module), opens no
network connection, and writes nothing.  It prints one JSON object on one line:

    {"python": "3.12.1", "missing": ["no-such-pkg"], "invalid": []}

The host has already validated every name; this script refuses anything else again, so it is safe to run by hand.
"""

from __future__ import annotations

import importlib.metadata
import importlib.util
import json
import re
import sys

_NAME = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9._-]{0,62}[A-Za-z0-9])?")


def _present(name: str) -> bool:
    try:
        importlib.metadata.distribution(name)
        return True
    except Exception:
        pass
    module = name.replace("-", "_")
    if "." in module:
        # find_spec of a dotted name imports the parent package; a name with a dot is only ever a distribution name.
        return False
    try:
        return importlib.util.find_spec(module) is not None
    except Exception:
        return False


def main(argv: list[str]) -> int:
    invalid = [name for name in argv if _NAME.fullmatch(name) is None]
    names = [name for name in argv if name not in invalid]
    missing = [name for name in names if not _present(name)]
    print(json.dumps({"python": sys.version.split()[0], "missing": missing, "invalid": invalid}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
