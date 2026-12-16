#!/usr/bin/python3
"""Install the Linux process-tree network boundary before loading UI code."""
import ctypes as c
import errno
import os
from pathlib import Path
import socket
import sys


class Comparison(c.Structure):
    _fields_ = [("arg", c.c_uint), ("op", c.c_uint),
                ("a", c.c_uint64), ("b", c.c_uint64)]


def isolate():
    lib = c.CDLL("libseccomp.so.2")
    lib.seccomp_init.restype = c.c_void_p
    ctx = c.c_void_p(lib.seccomp_init(0x7fff0000))  # SCMP_ACT_ALLOW
    if not ctx:
        raise RuntimeError("Cannot allocate syscall filter")
    for name in (b"socket", b"io_uring_setup"):
        nr = lib.seccomp_syscall_resolve_name(name)
        # Keep Unix-domain sockets for Chromium IPC. Deny async socket creation too.
        count = int(name == b"socket")
        rule = Comparison(0, 1, socket.AF_UNIX, 0)  # SCMP_CMP_NE
        if nr < 0 or lib.seccomp_rule_add_array(ctx, 0x50000 | errno.EPERM,
                                                nr, count, c.byref(rule)):
            raise RuntimeError("Cannot create network policy")
    if lib.seccomp_load(ctx):
        raise RuntimeError("Cannot enforce network policy")


if __name__ == "__main__":
    isolate()
    here = Path(__file__).resolve().parent
    os.chdir(here)
    os.environ.pop("NODE_OPTIONS", None)
    os.environ.pop("NODE_PATH", None)
    node = here / "node"
    os.execvp(str(node) if node.exists() else "node", ["node", "desktop.mjs", *sys.argv[1:]])
