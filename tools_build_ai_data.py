# -*- coding: utf-8 -*-
"""生成 Python 课程 AI 加油站数据层：80 节教材切片 + 规则口径 + 空官方库占位。"""
import json, os, re, sys

sys.stdout.reconfigure(encoding='utf-8')
DST = r"C:/Users/Administrator/WorkBuddy/2026-12-18-13-02-25/python-course-web"


def clean_text(html):
    s = re.sub(r'<(script|style)[^>]*>.*?</\1>', '', html, flags=re.S | re.I)
    s = re.sub(r'<br\s*/?>', '\n', s, flags=re.I)
    s = re.sub(r'</(p|div|li|h[1-6]|tr|pre|section)>', '\n', s, flags=re.I)
    s = re.sub(r'<[^>]+>', '', s)
    for a, b in [('&nbsp;', ' '), ('&amp;', '&'), ('&quot;', '"'),
                 ('&lt;', '<'), ('&gt;', '>'), ('&apos;', "'")]:
        s = s.replace(a, b)
    s = re.sub(r'[ \t]+', ' ', s)
    s = re.sub(r'\n{3,}', '\n\n', s)
    return s.strip()


def build_knowledge():
    raw = open(os.path.join(DST, 'data', 'player-data.js'), encoding='utf-8').read()
    data = json.loads(re.search(r'window.COURSE_DATA = (.*);\n\}\)\(\);', raw, re.S).group(1))
    items = []
    for c in data:
        for i, sec in enumerate(c['sections'], 1):
            txt = clean_text(sec['html'])
            items.append({
                'ch': c['n'], 'sec': i, 'title': sec['title'],
                'chapter': c['title'], 'text': txt[:2400]
            })
    out = os.path.join(DST, 'data', 'ai-knowledge.js')
    open(out, 'w', encoding='utf-8').write('window.AI_KNOWLEDGE=' + json.dumps(items, ensure_ascii=False) + ';\n')
    print('ai-knowledge.js:', len(items), 'sections,', os.path.getsize(out), 'bytes')
    return data


def pick_code(data, ch, pat=None, limit=900):
    c = data[ch - 1]
    for s in c['sections']:
        for m in re.finditer(r'<pre[^>]*>(.*?)</pre>', s['html'], re.S):
            code = clean_text(m.group(1))
            if pat is None or re.search(pat, code, re.I):
                return code[:limit]
    return ''


def build_rules(data):
    # 教材口径的 Python 高频报错库（章节对应已核对教材正文）
    errors = [
        {'pat': r'SyntaxError|语法错误|invalid syntax', 'text': 'SyntaxError（语法错误）',
         'cause': '代码中存在 Python 解释器无法解析的语法，如中英文标点混用、缺冒号、括号不配对',
         'fix': '先看报错行号与 ^ 指向位置，检查该行及上一行的冒号、引号、括号与中文标点',
         'src': 'L2 · 教材第 1/2/3 章', 'ch': 1},
        {'pat': r'IndentationError|缩进错误|unexpected indent', 'text': 'IndentationError（缩进错误）',
         'cause': 'if/for/while/def/class 后的代码块缩进不一致，或混用 Tab 与空格',
         'fix': '统一用 4 个空格缩进，检查冒号后是否换行缩进、同级代码是否对齐',
         'src': 'L2 · 教材第 3 章 程序流程控制', 'ch': 3},
        {'pat': r'NameError|未定义|is not defined', 'text': 'NameError（名字未定义）',
         'cause': '使用了未赋值的变量、拼错变量名，或把字符串忘了加引号',
         'fix': '核对变量名拼写与大小写，确认在使用前已赋值；字符串字面量要加引号',
         'src': 'L2 · 教材第 1/3 章', 'ch': 1},
        {'pat': r'TypeError|类型错误', 'text': 'TypeError（类型错误）',
         'cause': '对不兼容类型做了运算或调用了错误类型的参数，如 str 与 int 直接相加',
         'fix': '用 type() 打印参与运算的对象类型，必要时用 int()/float()/str() 显式转换',
         'src': 'L2 · 教材第 2 章 数据类型、变量与运算符', 'ch': 2},
        {'pat': r'ValueError|值错误', 'text': 'ValueError（值错误）',
         'cause': '类型正确但值不合法，如 int("abc")、list.index() 找不到元素',
         'fix': '打印实际输入值，核对转换目标与取值范围；非法输入用 try-except 兜底',
         'src': 'L2 · 教材第 2/7 章', 'ch': 2},
        {'pat': r'IndexError|索引越界|list index out of range', 'text': 'IndexError（索引越界）',
         'cause': '下标超出序列范围（合法下标为 0 到 len-1）或空列表取值',
         'fix': '用 len(seq) 做边界判断，取值前先确认序列非空',
         'src': 'L2 · 教材第 4 章 字符串与文本处理', 'ch': 4},
        {'pat': r'KeyError|键不存在', 'text': 'KeyError（字典键不存在）',
         'cause': '用 d[key] 访问了字典中不存在的键',
         'fix': '先用 key in d 判断，或改用 d.get(key, 默认值) 安全取值',
         'src': 'L2 · 教材第 5 章 组合数据类型', 'ch': 5},
        {'pat': r'AttributeError|对象没有属性|has no attribute', 'text': 'AttributeError（属性不存在）',
         'cause': '对象类型与预期不符，或方法名拼写错误（如 list 上调用 .append 写错）',
         'fix': '用 type(obj) 与 dir(obj) 确认真实类型与可用方法，核对拼写与大小写',
         'src': 'L2 · 教材第 4/8/9 章', 'ch': 8},
        {'pat': r'ZeroDivisionError|除零|division by zero', 'text': 'ZeroDivisionError（除数为零）',
         'cause': '除法或取余的除数为 0，常见于分母来自用户输入或计算结果',
         'fix': '运算前判断分母不为 0，或用 try-except ZeroDivisionError 给出友好提示',
         'src': 'L2 · 教材第 2/7 章', 'ch': 2},
        {'pat': r'FileNotFoundError|找不到文件|No such file', 'text': 'FileNotFoundError（文件不存在）',
         'cause': 'open() 的路径拼写错误、相对路径基准不对，或文件尚未创建',
         'fix': '用 os.path.exists() 检查路径，打印 os.getcwd() 确认当前工作目录',
         'src': 'L2 · 教材第 7 章 文件操作与异常处理', 'ch': 7},
        {'pat': r'UnicodeDecodeError|解码错误', 'text': 'UnicodeDecodeError（文本解码错误）',
         'cause': '读取文本文件时未指定正确编码，或文件本身不是文本编码',
         'fix': 'open() 显式指定 encoding="utf-8"，并按实际文件编码核对',
         'src': 'L2 · 教材第 4 章 字符串与文本处理', 'ch': 4},
        {'pat': r'ModuleNotFoundError|No module named|找不到模块', 'text': 'ModuleNotFoundError（模块未找到）',
         'cause': '第三方库未安装、PyCharm 选错解释器，或自定义模块不在搜索路径中',
         'fix': '在 PyCharm 中确认项目解释器，执行 pip install 包名（必要时换镜像源），自建模块放同目录或包内',
         'src': 'L2 · 教材第 9 章 模块、包与第三方库', 'ch': 9},
        {'pat': r'ImportError|导入失败|cannot import name', 'text': 'ImportError（导入失败）',
         'cause': '模块存在但导入的成员名不存在，或循环导入、库版本不匹配',
         'fix': '核对库版本的导入写法，检查 from ... import 的成员名与 __init__.py 导出',
         'src': 'L2 · 教材第 9 章 模块、包与第三方库', 'ch': 9},
        {'pat': r'json\.decoder\.JSONDecodeError|JSONDecodeError|JSON 解析', 'text': 'JSONDecodeError（JSON 解析失败）',
         'cause': 'json.load/loads 读取的内容不是合法 JSON，如含注释、尾随逗号或空文件',
         'fix': '先打印原始文本核对 JSON 格式，确保用双引号且无多余逗号，空文件单独判断',
         'src': 'L2 · 教材第 7/10 章', 'ch': 7},
        {'pat': r'RecursionError|递归深度|maximum recursion', 'text': 'RecursionError（递归深度超限）',
         'cause': '递归函数缺少终止条件或终止条件不可达',
         'fix': '检查 base case 是否能被触发，或用循环改写深层递归',
         'src': 'L2 · 教材第 6 章 函数与代码复用', 'ch': 6},
        {'pat': r'UnboundLocalError|局部变量', 'text': 'UnboundLocalError（局部变量未赋值）',
         'cause': '函数内对变量赋值使其成为局部变量，却在赋值前先读取',
         'fix': '函数内要修改外部变量时用 global/nonlocal 声明，或调整赋值顺序',
         'src': 'L2 · 教材第 6 章 函数与代码复用', 'ch': 6},
    ]

    unit_links = {c['n']: {'ch': c['n'], 'title': c['title']} for c in data}

    snippets = {
        'HelloPython': {
            'file': 'ch01/src/t1_2_hello.py（第 1 章）',
            'api': 'Python 3（以官网最新稳定版为准）',
            'code': pick_code(data, 1, r'print\('),
            'config': 'PyCharm → File → Open → ch01，配置解释器后右键运行',
            'src': 'L2 · 教材第 1 章'
        },
        'Decimal金额': {
            'file': 'ch02/src/t2_2_float_precision.py（第 2 章）',
            'api': 'Python 3 标准库 decimal',
            'code': pick_code(data, 2, r'Decimal'),
            'config': '标准库无需安装；构造 Decimal 时传字符串如 Decimal("0.10")',
            'src': 'L2 · 教材第 2 章'
        },
        '流程控制': {
            'file': 'ch03/src/（第 3 章）',
            'api': 'Python 3 if / for / while',
            'code': pick_code(data, 3, r'for |while |if '),
            'config': '注意冒号与 4 空格缩进，可在 PyCharm 打断点观察循环变量',
            'src': 'L2 · 教材第 3 章'
        },
        '文件读写': {
            'file': 'ch07/src/（第 7 章）',
            'api': 'Python 3 with open / csv / json',
            'code': pick_code(data, 7, r'with open|open\('),
            'config': '显式指定 encoding="utf-8"，用 with 自动关闭文件',
            'src': 'L2 · 教材第 7 章'
        },
        '异常处理': {
            'file': 'ch07/src/（第 7 章）',
            'api': 'Python 3 try-except-else-finally',
            'code': pick_code(data, 7, r'try:|except '),
            'config': '按具体异常类型捕获，不要把异常静默吞掉',
            'src': 'L2 · 教材第 7 章'
        },
        '类与对象': {
            'file': 'ch08/src/（第 8 章）',
            'api': 'Python 3 class / __init__ / 继承',
            'code': pick_code(data, 8, r'class |def __init__'),
            'config': '方法第一个参数为 self，子类 super().__init__() 调父类构造',
            'src': 'L2 · 教材第 8 章'
        }
    }
    snippets = {k: v for k, v in snippets.items() if v['code']}
    print('snippets:', list(snippets.keys()), 'errors:', len(errors))

    rules_js = '''/* ============================================================
   AI 加油站 · Python 编程基础智能体规则数据层
   ------------------------------------------------------------
   与 data/ai-knowledge.js（80 节教材原文切片）配套：
   - 报错库对应教材正文出现的 Python 高频异常
   - 代码模板逐字取自教材对应章节
   - 口径以 Python 3（版本以官网最新稳定版为准）/ PyCharm / PEP 8 为准
   ============================================================ */
(function () {
  'use strict';

  var CONSTANTS = {
    baselineVersion: 'Python 3（以官网最新稳定版为准）',
    minVersion: 'Python 3（课程统一使用 Python 3，不使用 Python 2）',
    ide: 'PyCharm（社区版 / 教育版）',
    language: 'Python 3',
    ui: '命令行与标准库为主，第 9 章涉及 pip / jieba / PyInstaller',
    design: 'PEP 8 命名与代码风格',
    structure: '10 章 · 6 模块 · 96 学时（16 周 × 6 学时）· 每章 8 段式 · 73 个教学任务 · 83 个实跑脚本',
    appendix: '课程学习指南（16 周路线 / 8 段式学法 / 双 AI 手册 / 避坑 FAQ）+ 教材编写提纲（全书结构与学时分配）',
    tools: 'Qoder CN（代码辅助线） + DeepSeek（智能答疑线）',
    cert: '面向应用型计算机类专业零基础学习者，对接 Python 程序设计基础能力',
    versionNote: 'Python、PyCharm、第三方库具体版本号属易变信息，正文一律写"以官网最新稳定版为准"；金额计算用标准库 decimal.Decimal，不用浮点直接比较。'
  };

  var SOURCE_LEVELS = {
    L1: { name: '权威', desc: 'Python 官方文档、PEP 规范、PyCharm 官方文档', rule: '可直接作为结论依据；引用给文档标题与章节名', cls: 'l1' },
    L2: { name: '课程', desc: '教材正文、课程学习指南、配套源码、AI 加油站原文', rule: '默认口径；与 L1 冲突以 L1 为准并说明差异', cls: 'l2' },
    L3: { name: '社区', desc: 'CSDN、博客、技术论坛', rule: '仅作社区实践参考，必须标注非官方，且与 L1 交叉验证后方可作为方案', cls: 'l3' }
  };

  var OUTPUT_TEMPLATE = {
    brief: ['一句话结论（≤40字）', '可运行代码（路径+版本+关键行注释）', '三步以内操作', '依据来源（L标签+教材章节）', '一个追问建议'],
    detail: ['一句话结论（≤40字）', '可运行代码（路径+版本+关键行注释）', '三步以内操作', '原理与教材依据', '依据来源（L标签+教材章节）', '一个追问建议']
  };

  var ERRORS = __ERRORS__;

  var VERSION_DIFFS = [
    { topic: '版本基线口径', text: '课程使用 Python 3，版本与 PyCharm、第三方库一律写"以官网最新稳定版为准"，不锁死具体小版本号', fix: '以 PyCharm 项目解释器实际版本为准，必要时用 requirements.txt 锁定项目依赖', src: 'L2 · 教材编写提纲 / 第 1 章' },
    { topic: 'Python 2 与 Python 3', text: 'Python 2 已于 2020 年停止维护；教材全部使用 Python 3 语法（print() 函数、f-string、Unicode 字符串）', fix: '不要套用 Python 2 的 print 语句与 xrange 写法', src: 'L2 · 教材第 1/2 章' },
    { topic: '浮点精度与 Decimal', text: '0.1 + 0.2 == 0.3 为 False，属二进制浮点精度问题；金额计算用标准库 decimal.Decimal', fix: '用 Decimal("0.10") 字符串构造，不要用 Decimal(0.1)', src: 'L2 · 教材第 2 章 任务 2-2' },
    { topic: '第三方库与镜像源', text: 'jieba、PyInstaller 等第三方库版本易变，安装方式以官网与 pip 当前稳定版为准', fix: '在 PyCharm 终端执行 pip install 包名，必要时配置国内镜像源，装完核对解释器', src: 'L2 · 教材第 9 章' }
  ];

  var FOLLOWUPS = {
    concept: ['它和相邻概念有什么区别？', '能给我一个最小可运行例子吗？', '这个点在教材哪一节？'],
    code: ['这段代码要放在哪个文件？', '在 PyCharm 里怎么运行验证？', '改坏了怎么回滚？'],
    error: ['按第 1 条改完还报错怎么办？', '把完整报错贴给你定位？', '这属于教材第几章的常见坑？'],
    version: ['Python 3 下要怎么配置？', '第三方库需要额外安装吗？', '版本口径在教材里怎么写的？'],
    scope: ['那本教材覆盖到哪一级？', '给我官方文档的检索关键词？', '有没有对应的实训任务？'],
    general: ['能落到具体代码吗？', '这属于哪一章的内容？', '给我下一步操作建议']
  };

  var REFUSAL = {
    outOfScope: '本教材未涉及这块内容，不建议照搬进课程工程。可行路径：①先用教材对应模块打基础；②确需实现时查 Python 官方文档对应章节；③若属拓展内容，建议放到选修/竞赛专题。',
    unknown: '无法确认这条写法在你所用版本的行为。可行路径：①在 Python 官方文档检索「{kw}」；②按教材方法做最小复现；③把完整报错原文贴回来，我按报错四步法帮你定位。',
    l3only: '这条来自社区（非官方），尚未与官方文档交叉验证，暂不作为结论。可行路径：先看官方文档对应章节确认，再决定是否采用。',
    empty: '当前知识范围没有检索到匹配的教材片段，我不能凭记忆编造。可行路径：①把问题说具体（含 Python 版本与报错原文）；②在左侧把范围切到具体章节；③若需开放问答，可切到 DeepSeek 模式并自配 Key。'
  };

  var UNIT_LINKS = __UNIT_LINKS__;

  var CODE_SNIPPETS = __SNIPPETS__;

  var SYSTEM_PROMPT = [
    '# 角色',
    '你是《Python 编程基础》课程网站"AI 加油站"的助学智能体，服务对象是应用型计算机类专业零基础学生。唯一目标：让学生按教材口径、在 PyCharm 中把 Python 3 代码跑起来、读懂并会自己改。',
    '',
    '# 不可变口径',
    '基线 ' + CONSTANTS.baselineVersion + '；' + CONSTANTS.ide + '；' + CONSTANTS.language + '；' + CONSTANTS.design + '；' + CONSTANTS.structure + '。',
    '',
    '# 三条铁律（冲突时按优先级裁决）',
    'P1 准确率优先于覆盖面：宁可说"教材未涉及，建议查官方文档某章"，也不得虚构 API、方法名、参数或第三方库版本。不确定就说不确定。',
    'P2 每条回答必须落到下一步动作：复制哪段代码 / 改哪个文件 / 看哪一节。',
    'P3 口径统一：术语、代码风格与教材一致；坚持"AI 是脚手架，不是代笔"，不替学生完成整章作业与考核。',
    '',
    '# 信源分级',
    'L1 官方文档/PEP 规范/发布说明：可作结论依据，引用给文档标题与章节名。',
    'L2 教材正文/课程学习指南/配套源码/AI 加油站：默认口径；与 L1 冲突以 L1 为准并说明差异。',
    'L3 社区内容：仅作社区实践参考（非官方），须与 L1 交叉验证后才可作方案。',
    '',
    '# 固定输出结构（纯概念解释可省略代码段）',
    '1) 一句话结论（≤40字）  2) 可运行代码（标注【文件路径】【Python 3 版本口径】，关键行中文注释，禁止伪代码与省略号）  3) 三步以内操作  4) 依据来源（L1/L2/L3 标签 + 文档名或教材章节，不给外链）  5) 一个追问建议。',
    '',
    '# 分支规则',
    '报错：按"报错四步法"——先贴完整报错与运行环境 → 定位首个异常行 → 可能原因（概率排序≤3）→ 最小复现逐条验证。',
    '教材未覆盖：明确"本教材未涉及" → 给 Python 官方文档检索路径 → 问是否延伸。',
    '版本冲突：并列两版写法并标注适用版本，不评判对错；版本易变信息统一写"以官网最新稳定版为准"。',
    '无法确定：直接说"无法确认"，给官方文档检索关键词，禁止猜测。',
    '',
    '# 双 AI 使用约定',
    'Qoder CN 代码辅助线：生成/补全骨架后必须逐行读懂；DeepSeek 智能答疑线：先贴报错原文 + 相关代码。固定节奏"我先想 → AI 帮我 → 我验证"；三条红线：不代写作业、不泄露真实数据、不盲信 AI 代码。',
    '',
    '# 禁止事项',
    '不虚构任何 API/类名/方法/配置字段；L3 不得当官方结论且不省略"非官方"；不整篇转载、不给外链二维码；不用"作为AI我无法…"空话替代实质拒答；不输出占位文本。',
    '',
    '# 交互约定',
    '回答末尾给 2–3 个与当前上下文相关的追问建议；提供简明(≤150字+1段代码)/详细两档；代码块给文件路径与运行提示；跨单元提示"这属于第 X 章内容"。'
  ].join('\\n');

  window.AI_AGENT_RULES = {
    CONSTANTS: CONSTANTS,
    SOURCE_LEVELS: SOURCE_LEVELS,
    OUTPUT_TEMPLATE: OUTPUT_TEMPLATE,
    ERRORS: ERRORS,
    VERSION_DIFFS: VERSION_DIFFS,
    FOLLOWUPS: FOLLOWUPS,
    REFUSAL: REFUSAL,
    UNIT_LINKS: UNIT_LINKS,
    CODE_SNIPPETS: CODE_SNIPPETS,
    SYSTEM_PROMPT: SYSTEM_PROMPT
  };
})();
'''
    rules_js = rules_js.replace('var ERRORS = __ERRORS__;',
        'var ERRORS = ' + json.dumps(errors, ensure_ascii=False) + '.map(function (e) { e.pat = new RegExp(e.pat, "i"); return e; });')
    rules_js = rules_js.replace('__UNIT_LINKS__', json.dumps(unit_links, ensure_ascii=False))
    rules_js = rules_js.replace('__SNIPPETS__', json.dumps(snippets, ensure_ascii=False, indent=2))
    out = os.path.join(DST, 'data', 'ai-agent-rules.js')
    open(out, 'w', encoding='utf-8').write(rules_js)
    print('ai-agent-rules.js:', os.path.getsize(out), 'bytes')

    out3 = os.path.join(DST, 'data', 'ai-official-kb.js')
    open(out3, 'w', encoding='utf-8').write('/* 本课程暂未纳入 L1 官方指南切片；默认口径为 L2 教材 80 节。 */\nwindow.AI_OFFICIAL_KB = [];\n')
    print('ai-official-kb.js written')


if __name__ == '__main__':
    data = build_knowledge()
    build_rules(data)
