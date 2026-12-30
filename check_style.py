"""离线回归。复用原验收，再核对基线、样式、颜色与首页交互。"""
import sys
sys.dont_write_bytecode = True

import check_landing as original  # 先限制路径和子进程环境，再载入测试依赖
from check_landing import ROOT, must, read
import json
import re
import shutil
import subprocess
import xml.etree.ElementTree as ET

BASE = ROOT / '_inputs' / 'gc_landing_style_1227'


def bundle(html):
    return json.loads(re.search(r'id="bundle">(.*?)</script>', html, re.S)[1])


def baseline(shell):
    # 输入已带屏幕样式和动效，改为与本任务的直接基线核对。
    for file in ('tests/dom.cjs', 'tests/smoke.cjs', 'tests/style.cjs', 'tests/fx.cjs',
                 'check_fx.py', 'src/workbook.js', 'src/catalog.txt', 'src/bot.js',
                 'src/tokens.css', 'src/tool.css', 'src/skins.css', 'src/theme.css', 'src/icons.js',
                 'src/aurora.svg', 'src/fx/paint.js', 'src/fx/live.js', 'src/fx/settings.css',
                 'src/fx/layers.css', 'src/fx/settings.html', 'src/fx/forma.json', 'FX_INUSE.json'):
        must((ROOT/file).read_bytes() == (BASE/file).read_bytes(), file+' 与原版不符')
    old, new = bundle(read(BASE/'index.html')), bundle(shell)
    must(new.keys() == old.keys(), '入口数据结构有变更')
    for key in old.keys() - {'pages'}:
        must(old[key] == new[key], key + ' 数据有变更')
    must(len(new['pages']) == 19 and old['pages'].keys() == new['pages'].keys(), '工具集合有变化')
    shared = read(ROOT/'src/tokens.css') + read(ROOT/'src/tool.css') + read(ROOT/'src/fx/layers.css')
    for key, page in new['pages'].items():
        parts = re.findall(r'<style id="gc-skin" media="screen">\n(.*?)</style>\n', page, re.S)
        must(len(parts) == 1, key+' 屏幕样式缺失或重复')
        css = parts[0]
        skin = '<style id="gc-skin" media="screen">\n'+css+'</style>\n'
        source = old['pages'][key]
        must(skin in source, key+' 内页样式发生变化')
        if key == 'member':
            addition = '\n'+read(ROOT/'src/member.js')
            must(page.count(addition)==1, '缺少培训建档接口')
            page = page.replace(addition, '')
        must(page == source, key+' 原有工具内容发生变化')
        must(skin+'</head>' in page, key+' 样式插入位置异常')
        must(css.startswith(shared),
             key+' 未使用公共样式')
        must(len(css[len(shared):].strip()) > 60, key+' 缺少页面专用规则')
        check_css(css, key)
    must(re.search(r'<style>(.*?)</style>',shell,re.S)[1] ==
         re.search(r'<style>(.*?)</style>',read(BASE/'index.html'),re.S)[1]+read(ROOT/'src/actions.css'),
         '首页基础视觉与动效样式有变动')
    print('PASS 19 页原文与样式、工作簿、目录、动效及四套原 JS 测试一致，仅档案页追加培训建档接口')


def check_css(css, where):
    flat = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    stack = []
    for mark in re.findall(r'[{}()\[\]]', flat):
        if mark in '{([':
            stack.append(mark)
        else:
            must(stack and stack.pop() == {'}':'{', ')':'(', ']':'['}[mark], where+' 样式括号不匹配')
    must(not stack, where+' 样式未闭合')
    refs = set(re.findall(r'var\((--gc-[\w-]+)', flat))
    defs = set(re.findall(r'(--gc-[\w-]+)\s*:', flat))
    must(not (refs-defs), where+' 缺少变量 '+str(refs-defs))
    for rule in ('prefers-color-scheme:dark', 'prefers-reduced-motion:reduce',
                 'animation:none!important', 'transition-duration:0s!important',
                 'prefers-reduced-transparency:reduce', ':focus-visible', 'backdrop-filter:',
                 'var(--gc-font)', 'var(--gc-radius)', 'var(--gc-fill)', 'var(--gc-shadow)'):
        must(rule in flat, where+' 未覆盖 '+rule)
    must(not re.search(r'@import|\burl\((?!#)', flat, flags=re.I), where+' 样式含外链')


def luminance(color):
    must(re.fullmatch('#[0-9a-fA-F]{6}', color), '需使用六位十六进制颜色 '+color)
    channels = [int(color[i:i+2],16)/255 for i in (1,3,5)]
    def linear(v):
        return v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
    return sum(w*linear(v) for w,v in zip((.2126,.7152,.0722),channels))


def contrast(a,b):
    lo, hi = sorted((luminance(a),luminance(b)))
    return (hi+.05)/(lo+.05)


def palettes(css):
    # 读取最终 CSS 的浅色和深色根声明，深色继承未覆盖的字号、间距等变量。
    light, dark = {}, {}
    blocks = re.findall(r'(?:@media\s*\(prefers-color-scheme:dark\)\s*\{\s*)?:root\s*\{[^{}]+\}',css)
    for block in blocks:
        declarations = dict(re.findall(r'--([\w-]+):\s*([^;{}]+);',block))
        if block.startswith('@media'):
            dark.update(declarations)
        else:
            light.update(declarations)
    for key in ('gc-bg', 'gc-ink', 'gc-paper', 'gc-muted', 'gc-link', 'intro', 'intro-body'):
        must(key in light and key in dark, '缺少主题配色 '+key)
    return light, {**light, **dark}


def check_contrast(css):
    light, dark = palettes(css)
    must(light['gc-bg'] != dark['gc-bg'] and light['gc-ink'] != dark['gc-ink'], '亮暗主题无变化')
    must(contrast('#000000','#ffffff')==21 and contrast('#ffffff','#ffffff')==1,'对比度公式基准错误')
    for label, colors in [('浅色',light),('深色',dark)]:
        pairs = [('gc-'+fg,'gc-'+bg) for fg in ('ink','body','muted','link','error','warning')
                 for bg in ('bg','paper','well','tint')]
        pairs += [('gc-on-fill','gc-fill'),('gc-on-fill','gc-over'),('intro-ink','intro'),
                  ('intro-body','intro'),('over-ice','intro')]
        results = []
        for fg,bg in pairs:
            ratio = contrast(colors[fg],colors[bg])
            must(ratio >= 4.5, f'{label} {fg}/{bg} 对比度 {ratio:.3f} 低于 4.5')
            results.append(ratio)
        focus = min(contrast(colors['gc-focus'],colors['gc-'+bg]) for bg in ('bg','paper','well'))
        must(focus >= 3, label+' 焦点环对比度不足')
        print(f'PASS {label} {len(pairs)} 组纯色文字与底色最低 {min(results):.2f}:1，焦点环最低 {focus:.2f}:1')


def check_shell(shell):
    css = re.search(r'<style>(.*?)</style>',shell,re.S)[1]
    check_css(css, '首页')
    check_contrast(css)
    for rule in ('color-scheme:light;', 'color-scheme:dark;', 'var(--gc-step)', 'var(--gc-control)', 'var(--gc-ease)',
                 '--gc-rise:', 'PingFang SC', 'Microsoft YaHei', '#measures', '.item:hover',
                 'button:active', '.grid{display:grid;grid-template-columns:repeat(3,',
                 '.grid{grid-template-columns:repeat(2,', '.grid{grid-template-columns:minmax(0,1fr)',
                 '#find:focus-within', 'nav button.on', 'dialog::backdrop'):
        must(rule in css, '首页缺失 '+rule)
    artwork = re.search(r'(<svg class="aurora".*?</svg>)',shell,re.S)[1]
    drawing = ET.fromstring(artwork)
    names = [n.attrib['id'] for n in drawing.iter() if 'id' in n.attrib]
    must(len(names)==len(set(names)) and set(names)==set(re.findall(r'url\(#(\w+)\)',artwork)),
         '背景渐变标识重复或缺失')
    must("connect-src 'none'" in shell and "default-src 'none'" in shell, '入口缺少离线限制')
    print('PASS 双主题变量、离线矢量、三档列表、焦点、低动态与降低透明度规则')
    node = shutil.which('node') or 'D:/ai/node.exe'
    subprocess.run([node,'tests/style.cjs'],cwd=ROOT,stdin=subprocess.DEVNULL,check=True,timeout=45)


if __name__ == '__main__':
    try:
        original.verify()
        html = read(ROOT/'index.html')
        baseline(html)
        check_shell(html)
        print('PASS check_style.py')
    except Exception as e:
        print('FAIL', e)
        raise SystemExit(1)
