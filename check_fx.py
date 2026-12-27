"""离线核对发行入口的工作页面、真实 Canvas 帧与跨进程保存的动效偏好。"""
import sys
sys.dont_write_bytecode = True

from check_landing import ROOT, WORK, inspect_html, must, read
from pathlib import Path
import json
import os
import re
import shutil
import subprocess
import uuid


def verify():
    html = read(ROOT/'index.html')
    inspect_html(html)
    from src.build import product
    pages, shell, _ = product()
    must(shell == html, '请重新生成 index.html')
    must(not (ROOT/'course').exists() and not list((ROOT/'src').glob('course*')), '仍有未清理的补丁')
    for name in ('index.html', 'src/home.js', 'src/home.html', 'src/build.py'):
        must(not re.search('course|8 周带练课', read(ROOT/name), re.I), name+' 仍有补丁引用')
    bundle = json.loads(re.search(r'id="bundle">(.*?)</script>', html, re.S)[1])
    must(len(pages) == len(bundle['catalog']) == 19, '工具数不符')
    must('fxStudio' not in html and 'fxStage' not in html, '入口仍依赖独立演示')
    source = json.loads(read(ROOT/'src/fx/forma.json'))['effects']
    usage = json.loads(read(ROOT/'FX_INUSE.json'))
    names = {'首页', *(t['name'] for t in bundle['catalog'])}
    must(len(source) == 26 and len(names) == 20 and set(usage['pages']) == names, '原效果或页面清单不齐')
    must(usage['toggle'] and '工作台动效' in usage['toggle'], '未说明动效开关')
    for name, ids in usage['pages'].items():
        must(len(ids) == len(set(ids)) and set(ids) <= set(source), name+' 含重复或未知效果')
    for k, page in pages.items():
        must(page == read(ROOT/'tools'/(k+'.html')), k+' 页面与发行包不符')
        inspect_html(page)
    for key, page in {'首页':html, **pages}.items():
        tag = '<style>' if key == '首页' else '<style id="gc-skin" media="screen">'
        css = page.split(tag, 1)[1].split('</style>', 1)[0]
        for token in ('canvas.gc-fx-sky','canvas.gc-fx-touch','pointer-events:none!important',
                      'display:block!important','isolation:isolate','gc-sheen','data-gc-fx=off'):
            must(token in css, key+' 缺少屏幕规则 '+token)
    print('PASS 离线构建、19 个内页、清单与 26 项原始效果 ID 对照')

    node = shutil.which('node') or 'D:/ai/node.exe'
    canvas = Path('C:/Users/LEGION/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@napi-rs/canvas')
    if not (ROOT/'node_modules/@napi-rs/canvas').is_dir() and canvas.is_dir():
        os.environ.setdefault('FX_CANVAS', str(canvas))
    for key in ('XDG_DATA_HOME','XDG_STATE_HOME'):
        os.environ[key] = str(WORK)
    os.environ['DISABLE_SYSTEM_FONTS_LOAD'] = '1'
    os.environ.pop('NAPI_RS_NATIVE_LIBRARY_PATH', None)
    WORK.mkdir(exist_ok=True)
    # 使用独立 Web Storage，每次启动均为新进程，不触碰浏览器配置或上次验收文件。
    db = WORK / ('motion-'+uuid.uuid4().hex+'.sqlite')
    for mode in ('pages','restore','disabled','preset'):
        subprocess.run([node, '--experimental-webstorage', '--localstorage-file='+str(db),
                        'tests/fx.cjs', mode], cwd=ROOT, stdin=subprocess.DEVNULL,
                       check=True, timeout=100)


if __name__ == '__main__':
    try:
        verify()
        print('PASS check_fx.py')
    except Exception as error:
        print('FAIL', error)
        raise SystemExit(1)
