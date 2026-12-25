# -*- coding: utf-8 -*-
"""从《Python编程基础》10 个章 HTML 无损抽取全部小节，生成 player-data.js 与 chapter-index.js。"""
import json, os, re, sys

sys.stdout.reconfigure(encoding='utf-8')
SRC = r"C:/Users/Administrator/Desktop/2026-12-05-11-36-41/2026-12-05-11-36-41"
DST = r"C:/Users/Administrator/WorkBuddy/2026-12-18-13-02-25/python-course-web"

MODULES = {
    1: '模块一 · 启航：环境与 AI 工具',
    2: '模块二 · 语言基础与程序逻辑',
    3: '模块二 · 语言基础与程序逻辑',
    4: '模块三 · 数据组织与代码复用',
    5: '模块三 · 数据组织与代码复用',
    6: '模块三 · 数据组织与代码复用',
    7: '模块四 · 文件、异常与工程化',
    8: '模块五 · 面向对象程序设计',
    9: '模块五 · 面向对象程序设计',
    10: '模块六 · 综合实战',
}

# 原教学网站 app.js 中的章节简介与项目说明（保持官方口径）
SITE_DESC = {
    1: '安装 Python 与 PyCharm、配置解释器、运行第一个程序；双 AI 首课。',
    2: '校园超市收银：变量与类型、浮点精度翻车、类型转换、f-string 小票。',
    3: '成绩等级判定、猜数字游戏、九九乘法表；用断点观察循环变量。',
    4: '报名表文本清洗、切片提取、f-string 通知模板批量生成。',
    5: '序列→映射→集合→四类容器对比选用（原第 5+6 章合并）。',
    6: '函数定义、参数、返回值、作用域、递归与 docstring。',
    7: '先存得下、再崩不了：CSV/JSON 读写、try-except-else-finally（原第 8+9 章合并）。',
    8: '类与对象→封装→继承与多态→综合建模（原第 10+11 章合并）。',
    9: '模块拆分、pip 与镜像源、jieba 分词、PyInstaller 打包。',
    10: '全书唯一项目：需求→建模→编码→持久化→测试→交付，含必做 AI 问答助手。',
}
SITE_TAGS = {
    1: ['环境搭建', '正文已完成'], 2: ['体例样板', '精度重点'],
    3: ['分支', '循环'], 4: ['切片', '文本清洗'],
    5: ['原5+6合并'], 6: ['函数', '递归'],
    7: ['原8+9合并'], 8: ['原10+11合并'],
    9: ['模块化', '打包'], 10: ['唯一项目', 'AI助手必做'],
}


def clean(s):
    s = re.sub(r'<[^>]+>', '', s)
    for a, b in [('&nbsp;', ' '), ('&amp;', '&'), ('&quot;', '"'),
                 ('&lt;', '<'), ('&gt;', '>'), ('&#39;', "'")]:
        s = s.replace(a, b)
    return re.sub(r'\s+', ' ', s).strip()


def parse_chapter(n):
    path = os.path.join(SRC, 'Python编程基础-第%d章.html' % n)
    raw = open(path, encoding='utf-8', errors='ignore').read()
    body = re.search(r'<body[^>]*>(.*)</body>', raw, re.S).group(1)
    css = re.search(r'<style[^>]*>(.*?)</style>', raw, re.S).group(1)

    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', body, re.S)
    h2 = re.search(r'<h2[^>]*>(.*?)</h2>', body, re.S)
    sub = re.search(r'<p class="sub">(.*?)</p>', body, re.S)
    title = clean(h1.group(1)) if h1 else '第 %d 章' % n
    subtitle = clean(h2.group(1)) if h2 else ''
    desc = clean(sub.group(1)) if sub else ''
    kpis = [clean(k[0]) + ' ' + clean(k[1])
            for k in re.findall(r'<div class="kpi"><b>(.*?)</b><span>(.*?)</span></div>', body, re.S)]

    starts = list(re.finditer(r'<section class="sec" id="s(\d+)"', body))
    assert len(starts) == 8, 'CH%d sections=%d' % (n, len(starts))
    footer = body.find('<footer', starts[0].start())
    sections = []
    for i, m in enumerate(starts):
        sn = int(m.group(1))
        end = starts[i + 1].start() if i + 1 < len(starts) else (footer if footer > 0 else len(body))
        s_html = re.sub(r'(?:\s*</section>\s*)+$', '', body[m.start():end]).strip()
        sh = re.search(r'<h2[^>]*>(.*?)</h2>', s_html, re.S)
        sec_title = clean(sh.group(1)) if sh else '第 %d 节' % sn
        sections.append({'id': 's%d-%d' % (n, sn), 'title': sec_title, 'html': s_html})

    hm = re.search(r'本章\s*(\d+)\s*学时', desc)
    hours = int(hm.group(1)) if hm else 0
    tm = re.search(r'(\d+)\s*个任务', desc)
    tasks = int(tm.group(1)) if tm else 0
    return {
        'n': n, 'title': title, 'subtitle': subtitle, 'meta': kpis,
        'badge': MODULES[n], 'module': MODULES[n],
        'desc': desc, 'hours': hours, 'tasks': tasks,
        'sections': sections
    }, css


def main():
    chapters, css_list = [], []
    for n in range(1, 11):
        ch, css = parse_chapter(n)
        chapters.append(ch)
        if css not in css_list:
            css_list.append(css)
        print('CH%02d %-38s %2d h | %d secs | %d chars' %
              (n, ch['title'][:38], ch['hours'], len(ch['sections']), sum(len(s['html']) for s in ch['sections'])))

    assert len(css_list) == 1, 'chapter CSS differs: %d' % len(css_list)
    total = sum(len(c['sections']) for c in chapters)
    print('chapters: %d, sections: %d, css: %d bytes' % (len(chapters), total, len(css_list[0])))

    js = ('(function(){\n  "use strict";\n  window.COURSE_CSS = ' +
          json.dumps(css_list[0], ensure_ascii=False) +
          ';\n  window.COURSE_DATA = ' +
          json.dumps(chapters, ensure_ascii=False) + ';\n})();\n')
    out = os.path.join(DST, 'data', 'player-data.js')
    open(out, 'w', encoding='utf-8').write(js)
    print('WROTE', out, os.path.getsize(out), 'bytes')

    idx = []
    for c in chapters:
        tag = 'basic' if c['n'] <= 7 else ('advanced' if c['n'] <= 9 else 'project')
        idx.append({
            'n': c['n'], 'title': c['title'].replace('第 %d 章　' % c['n'], ''),
            'full': c['title'], 'hours': c['hours'], 'module': c['module'],
            'sections': len(c['sections']), 'desc': SITE_DESC[c['n']],
            'tag': tag, 'tasks': c['tasks'], 'points': 100, 'ai': 1,
            'tags': SITE_TAGS[c['n']]
        })
    out2 = os.path.join(DST, 'data', 'chapter-index.js')
    open(out2, 'w', encoding='utf-8').write('window.CHAPTER_INDEX=' + json.dumps(idx, ensure_ascii=False) + ';\n')
    print('WROTE', out2, os.path.getsize(out2), 'bytes')
    print('TOTAL hours:', sum(c['hours'] for c in chapters),
          'tasks:', sum(c['tasks'] for c in chapters))


if __name__ == '__main__':
    main()
