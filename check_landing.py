"""离线验收。仅读取交付物与来源，在内存中运行 JavaScript，不启动浏览器。"""
import sys
sys.dont_write_bytecode = True
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WORK = ROOT / '.work'
if os.name == 'nt' and ROOT != Path('D:/team/work/gc_landing_opt_1230'):
    raise SystemExit('请在已授权的 D 盘任务目录运行')
if WORK.resolve() != WORK:
    raise SystemExit('临时目录越界')
WORK.mkdir(exist_ok=True)
for variable in ('TEMP','TMP','TMPDIR','PYTHONPYCACHEPREFIX','XDG_CACHE_HOME','XDG_CONFIG_HOME',
                 'APPDATA','LOCALAPPDATA','HOME','USERPROFILE','NPM_CONFIG_CACHE',
                 'SQLITE_TMPDIR','XDG_DATA_HOME','XDG_STATE_HOME'):
    os.environ[variable] = str(WORK)
os.environ['PYTHONDONTWRITEBYTECODE']='1'
os.environ['NODE_DISABLE_COMPILE_CACHE']='1'
for variable in ('NODE_OPTIONS','NODE_COMPILE_CACHE','NODE_V8_COVERAGE','NODE_REDIRECT_WARNINGS','NODE_PATH'):
    os.environ.pop(variable,None)

import json
import re
import shutil
import subprocess
from html.parser import HTMLParser

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8',errors='replace',line_buffering=True)
PACK=ROOT/'_inputs'/'gc_landing_style_1227'/'tools'


def must(condition, reason):
    if not condition:
        raise ValueError(reason)


def read(path):
    return path.read_text(encoding='utf-8-sig')


class Offline(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for k, value in attrs:
            if k in ('src','href','action','poster','xlink:href','srcset') and value:
                must(value.startswith(('#','data:')), f'{tag} 含非内嵌依赖 {k}={value[:70]}')


def inspect_html(s):
    parser=Offline()
    parser.feed(s)
    parser.close()
    must(not re.search(r'@import\b|url\(\s*["\x27]?(?:https?:|//)|\b(?:fetch|WebSocket|XMLHttpRequest|sendBeacon)\s*\(',s,re.I),
         '含外部请求或样式依赖')


def verify():
    doc=json.loads(read(ROOT/'LANDING_MANIFEST.json'))
    records=doc['tools']
    expected={p.resolve() for p in PACK.glob('*.html')}
    must(len(records)==len(expected)==19,'清单及预览包都应有 19 项')
    shell=read(ROOT/'index.html')
    inspect_html(shell)
    found=re.search(r'<script type="application/json" id="bundle">(.*?)</script>',shell,re.S)
    must(found,'入口缺少工具数据')
    bundle=json.loads(found[1])
    catalog=bundle['catalog']
    must(len(catalog)==len(bundle['pages'])==19,'入口工具数量有误')
    names,sources,entries,ids=set(),set(),set(),set()
    for record,card in zip(records,catalog,strict=True):
        must(all(isinstance(record.get(k),str) and record[k].strip()
                 for k in ['name','source','entry','how','access']),f'字段不全 {record}')
        source,entry=map(Path,[record['source'],record['entry']])
        for p in (source,entry):
            must(p.is_absolute() and p.is_file(),f'路径应为存在的绝对路径 {p}')
        k=card['id']
        must(source.resolve()==PACK/(k+'.html'),f'{k} 来源不是对应的只读工具副本')
        must(entry.resolve()==ROOT/'tools'/(k+'.html'),f'{k} 入口不在任务工具目录')
        must(record['name']==card['name'] and record['how']==card['how'],f'{k} 清单与页面不符')
        must(record['access'].startswith((ROOT/'index.html').as_posix()+'#'+k+' '),f'{k} 缺少入口路由')
        must(source.stat().st_size>0, f'{k} 原件为空')
        for seen,value in [(sources,source.resolve()),(entries,entry.resolve()),(names,record['name']),(ids,k)]:
            must(value not in seen,f'清单重复 {value}')
            seen.add(value)
        content=read(entry)
        must(content==bundle['pages'][k],f'{k} 工作台内嵌版本与单页不一致')
        must('location.replace("../index.html#'+k+'")' in content,f'{k} 直达路由错误')
        inspect_html(content)
    must(sources==expected,'有原工具漏接或来源与工具包不符')
    must(ids==set(bundle['pages']),'工具卡片与内嵌页不一一对应')
    # 在内存中重新构造，避免清单将本地无关页面指作交付物。
    from src.build import product
    pages,expected_shell,manifest=product()
    must(pages==bundle['pages'] and json.loads(manifest)==doc and expected_shell==shell,
         '生成结果与来源、接入代码或清单不一致')
    report=read(ROOT/'REPORT.md')
    table=[line.split('|')[1].strip() for line in report.splitlines() if line.startswith('| ')][1:]
    must(table==[t['name'] for t in records] and '[index.html](./index.html)' in report,
         '报告的入口或工具明细不齐')
    print('PASS 19 个唯一来源、名称、绝对入口与路由，内嵌内容与工作副本一致')
    node=shutil.which('node') or ('D:/ai/node.exe' if Path('D:/ai/node.exe').is_file() else None)
    must(node,'需要已安装的 Node.js 22 或更新版本')
    result=subprocess.run([node,'tests/smoke.cjs'],cwd=ROOT,stdin=subprocess.DEVNULL,
                          stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=90)
    print(result.stdout.decode('utf-8','replace'),end='')
    must(result.returncode==0,f'页面冒烟失败，Node 退出码 {result.returncode}')
    print('PASS check_landing.py')


if __name__=='__main__':
    try:
        verify()
    except Exception as error:
        print('FAIL',error)
        raise SystemExit(1)

