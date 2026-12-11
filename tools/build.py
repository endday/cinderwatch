#!/usr/bin/env python3
# tools/build.mjs 的包装：参数原样透传（--check / --minify / --dev）。
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    script = os.path.join(ROOT, 'tools', 'build.mjs')
    subprocess.check_call(['node', script, *sys.argv[1:]])


if __name__ == '__main__':
    main()
