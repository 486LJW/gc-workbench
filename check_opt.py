"""离线运行指定工作台内嵌的实际脚本，包括旧版对照。"""
import sys
sys.dont_write_bytecode = True

from check_landing import ROOT, inspect_html, must, read
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess


def verify(target):
    shell = read(target)
    inspect_html(shell)
    data = json.loads(re.search(r'id="bundle">(.*?)</script>', shell, re.S)[1])
    must(len(data['catalog']) == len(data['pages']) == 19, '工具数有误')
    for page in data['pages'].values():
        inspect_html(page)
    # SVG 的标准命名空间是标识符。旧入口也可以参加相同的行为测试。
    must(not re.search(r'https?://|(?<![A-Za-z0-9\\])[A-Za-z]:[\\/](?!/)|file:/+',
                       shell.replace('http://www.w3.org/2000/svg',''), re.I),
         '入口包含外部网址或本机路径')
    print('PASS 单文件、19 个内嵌工具和离线约束')
    node = shutil.which('node') or 'D:/ai/node.exe'
    result = subprocess.run([node, 'tests/opt.cjs', str(target)], cwd=ROOT,
                            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, timeout=100)
    print(result.stdout.decode('utf-8', errors='replace'), end='')
    must(result.returncode == 0, '功能检查未全部通过')
    print('PASS check_opt.py')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--target', type=Path, default=Path('index.html'), help='被测工作台 HTML 路径')
    try:
        verify(parser.parse_args().target.resolve(strict=True))
    except Exception as error:
        print('FAIL', error)
        raise SystemExit(1)
