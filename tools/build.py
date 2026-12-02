#!/usr/bin/env python3
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    script = os.path.join(ROOT, 'tools', 'build.mjs')
    subprocess.check_call(['node', script, *sys.argv[1:]])


if __name__ == '__main__':
    main()
