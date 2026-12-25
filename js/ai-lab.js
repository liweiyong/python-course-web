/* ============================================================
   AI 加油站 · 课程助学智能体（三层优化落地版）
   ------------------------------------------------------------
   本地模式：教材切片(L2) + 规则层(报错库/版本库/追问/拒答) → 五段结构化回答
   DeepSeek 模式：注入系统提示词 + 教材上下文 + 当前单元，开放问答
   交互：开场引导 / 上下文感知 / 简明-详细 / 代码复制+权限提示 /
         追问气泡 / 反馈闭环 / 兜底降级+转人工 / 无障碍 / 边界声明
   ============================================================ */
(function () {
  'use strict';

  var KB = window.AI_KNOWLEDGE || [];       // L2 教材 80 节
  var OKB = window.AI_OFFICIAL_KB || [];     // L1 官方文档切片
  var RULES = window.AI_AGENT_RULES || {};
  var ERRORS = RULES.ERRORS || [];
  var VDIFFS = RULES.VERSION_DIFFS || [];
  var FOLLOWUPS = RULES.FOLLOWUPS || {};
  var REFUSAL = RULES.REFUSAL || {};
  var ULINK = RULES.UNIT_LINKS || {};
  var SNIPPETS = RULES.CODE_SNIPPETS || {};
  var SYS = RULES.SYSTEM_PROMPT || '';

  var logEl = document.getElementById('chatLog');
  var inputEl = document.getElementById('chatInput');
  var formEl = document.getElementById('chatForm');
  var sendBtn = document.getElementById('sendBtn');
  var countEl = document.getElementById('charCount');
  var scopeEl = document.getElementById('chapterScope');
  var nameEl = document.getElementById('agentName');
  var statusEl = document.getElementById('agentStatus');
  var modalEl = document.getElementById('settingsModal');
  var ctxChip = document.getElementById('ctxChip');

  var STORE_CHAT = 'py-ai-chat-v2';
  var STORE_SET = 'py-ai-settings-v1';
  var STORE_CTX = 'py-current-unit';
  var STORE_FB = 'py-ai-feedback-v1';
  var STORE_UNRESOLVED = 'py-ai-unresolved-v1';
  var STORE_ONBOARD = 'py-ai-onboarded-v1';
  var STORE_DEPTH = 'py-ai-depth-v1';

  var state = {
    mode: 'local',
    history: [],
    scope: 'all',
    depth: get(STORE_DEPTH, 'brief'),
    context: null,
    lastAnswer: null
  };

  /* ---------- 术语（与 Python 教材口径一致） ---------- */
  var TERMS = {
    'Python 3': { d: '课程使用的 Python 主版本，具体小版本以官网最新稳定版为准；不兼容 Python 2。', b: '它不是“Python 2 的升级补丁”，print 在 Python 3 是函数。' },
    '解释器': { d: '负责逐行执行 Python 源码的程序，PyCharm 需要为项目选定解释器。', b: '它不等于 PyCharm，IDE 只是编辑器与运行入口。' },
    'PyCharm': { d: '课程统一使用的 Python IDE（社区版 / 教育版），负责建项目、配解释器、调试与运行。', b: '它不自带所有第三方库，需要 pip 安装到当前解释器。' },
    'Qoder CN': { d: '课程代码辅助线：在 PyCharm 内生成/补全骨架、逐行解释、重构与生成测试用例。', b: '生成后必须逐行读懂并实机验证，不能整章代写。' },
    'DeepSeek': { d: '课程智能答疑线：概念类比、报错四步法解析、方案对比与出题自测。', b: '提问要先贴报错原文与相关代码，答案需回到教材与实机验证。' },
    'PEP 8': { d: 'Python 官方代码风格指南：蛇形命名、常量全大写、4 空格缩进、适当空行与注释。', b: '它是风格约定，不决定程序能否运行。' },
    'print': { d: 'Python 3 的内置输出函数，如 print("Hello, Python!")，支持 f-string 与 sep/end 参数。', b: 'Python 2 的 print 语句写法在 Python 3 会报 SyntaxError。' },
    '变量': { d: '用名字绑定对象的引用，如 price = 9.9；无需预先声明类型，赋值即创建。', b: '变量名区分大小写，不能用关键字开头或纯数字开头。' },
    'int': { d: '整数类型，如 3、-10；Python 3 的 int 精度可视为任意大。', b: '它和 float 直接运算的结果通常是 float。' },
    'float': { d: '双精度浮点数，如 2.5；二进制表示导致 0.1 + 0.2 不等于 0.3。', b: '金额计算不要用 float 直接比较，应改用 Decimal。' },
    '浮点精度': { d: '0.1 与 0.2 在二进制中无法精确表示，相加得到 0.30000000000000004，所以 0.1 + 0.2 == 0.3 为 False；处理金额请用标准库 decimal.Decimal（传字符串构造）。', b: '这不是 Python 的 bug，不要用 float 直接比较金额。' },
    '0.1 + 0.2': { d: '经典的二进制浮点精度示例：0.1 + 0.2 得到 0.30000000000000004，不等于 0.3；教材第 2 章任务 2-2 用 Decimal("0.10") 解决。', b: '它不能靠 round() 彻底解决金额计算，应用 Decimal。' },
    'Decimal': { d: '标准库 decimal 提供的精确十进制类型，处理金额用 Decimal("0.10") 构造。', b: '不要用 Decimal(0.1) 从浮点构造，会带入浮点误差。' },
    'str': { d: '字符串类型，不可变字符序列，支持切片、split、strip、replace、join 等方法。', b: 'str 与 int 不能直接相加，需要 int()/str() 显式转换。' },
    'bool': { d: '布尔类型，只有 True 与 False；比较运算与逻辑运算返回 bool。', b: 'True 是 1 的特殊子类，但语义上应只用于条件判断。' },
    'None': { d: '表示“没有值”的空对象，常用于函数默认返回或空结果。', b: '它不等于 0、空字符串或空列表，判断要用 is None。' },
    'f-string': { d: 'Python 3.6+ 的格式化字符串，如 f"应付：{price:.2f} 元"，可读性好。', b: '它不能用反斜杠直接在表达式部分换行（旧版本限制）。' },
    'input': { d: '从标准输入读取一行字符串，常配合 int()/float() 转换后参与计算。', b: '它永远返回 str，不自动转成数字。' },
    'type': { d: '内置函数，返回对象的类型，如 type(3) 得到 <class "int">。', b: '看类型用 type()，判断继承关系用 isinstance()。' },
    '运算符': { d: '算术、比较、逻辑、赋值等符号，如 + - * / // % **、and or not。', b: '/ 总返回 float，整除是 //，幂运算是 **。' },
    '优先级': { d: '表达式的求值顺序：括号 > 乘除 > 加减 > 比较 > not > and > or。', b: '不确定时加括号，不要靠记忆硬扛复杂表达式。' },
    'if': { d: '条件分支语句，配合 elif / else 与 4 空格缩进表达业务规则。', b: '条件后必须写冒号，elif 不是 else if。' },
    'for': { d: '遍历可迭代对象的循环，如 for i in range(1, 10):，适合已知次数或遍历容器。', b: 'Python 没有传统 for(int i=0;... ) 三段式写法。' },
    'while': { d: '条件满足时重复执行，适合次数未知、靠状态退出的循环。', b: '务必保证循环条件能变为 False，否则死循环。' },
    'break': { d: '立即结束当前循环；continue 则跳过本次剩余语句进入下一轮。', b: '它们只影响最近的一层循环。' },
    'range': { d: '生成整数序列的可迭代对象，range(1, 10) 含 1 不含 10。', b: 'range 本身不生成列表，需要时再 list(range(...))。' },
    '列表': { d: 'list 是有序可变序列，用 [] 表示，支持 append、pop、sort、切片。', b: 'list 可变，不能作为字典的键。' },
    '元组': { d: 'tuple 是有序不可变序列，用 () 表示，适合不应被修改的数据记录。', b: '单元素元组必须写逗号 (1,)，否则只是括号表达式。' },
    '字典': { d: 'dict 是键值对映射，用 {key: value} 表示，按键取值速度快。', b: 'key 必须可哈希且唯一；直接访问不存在的键会 KeyError。' },
    '集合': { d: 'set 是无序不重复元素集合，用于去重与交并差运算。', b: 'set 元素必须可哈希，不能放列表。' },
    '切片': { d: '用 seq[start:stop:step] 提取子序列，遵循左闭右开，如 s[1:4]。', b: '切片产生新对象，不会修改原字符串或列表。' },
    '推导式': { d: '用 [x for x in items if ...] 一行生成列表，字典/集合也有对应推导式。', b: '超过两层嵌套就不宜再压缩，可读性优先。' },
    '函数': { d: '用 def 定义的可复用代码块，可接收参数并 return 返回值。', b: '没有 return 时默认返回 None，不是“没有返回值”。' },
    '参数': { d: '函数定义时的形参，可有默认值；调用时传实参，支持位置参数与关键字参数。', b: '默认参数不要用可变对象（如 []），会在多次调用间共享。' },
    '返回值': { d: 'return 把结果交还调用方并结束函数；可返回多个值（本质是元组）。', b: 'print 只是打印，不等于 return。' },
    '作用域': { d: '变量可见范围：局部（函数内）→ 闭包 → 全局 → 内置，按 LEGB 顺序查找。', b: '函数内给变量赋值会创建局部变量，先读后赋值会 UnboundLocalError。' },
    'global': { d: '在函数中声明使用全局变量；nonlocal 用于修改外层嵌套函数变量。', b: '不要用 global 代替参数传递与返回值。' },
    '递归': { d: '函数调用自身，必须有可到达的终止条件（base case）。', b: '终止条件不可达会触发 RecursionError。' },
    'docstring': { d: '函数或类首行的三引号文档字符串，可用 __doc__ 与 help() 查看。', b: '它是说明文档，不是普通注释，位置必须在第一行。' },
    'lambda': { d: '匿名函数表达式，如 lambda x: x * 2，常用于 sorted 的 key 等简短场景。', b: '复杂逻辑应写 def，不要强行压缩成 lambda。' },
    '文件': { d: '通过 open(path, mode, encoding="utf-8") 读写，文本模式返回 str。', b: '它不自动关闭，必须用 with 或手动 close。' },
    'with': { d: '上下文管理语句，如 with open(...) as f:，离开缩进块自动释放资源。', b: 'with 不是异常处理，但需要配合异常捕获处理读写错误。' },
    'CSV': { d: '逗号分隔的纯文本表格格式，标准库 csv 负责读写，Excel 打开需选对编码。', b: 'CSV 没有数据类型，读出来都是字符串。' },
    'JSON': { d: '轻量级数据交换格式，标准库 json 的 dump/load 与 dumps/loads 对应文件与字符串。', b: 'JSON 字符串必须用双引号，不支持注释与尾随逗号。' },
    '异常': { d: '程序运行中的非正常情况，Python 用异常对象表示，可捕获处理或向上抛出。', b: '它不能代替正常的业务条件判断。' },
    'try-except': { d: '捕获并处理异常的结构，可加 else（未异常时执行）与 finally（总会执行）。', b: '不要裸 except 吞掉所有错误，应捕获具体异常类型。' },
    'raise': { d: '主动抛出异常对象，用于校验输入或表达业务约束。', b: 'raise 后需要给出明确异常类型与提示信息。' },
    'class': { d: '定义类的关键字，类是对象的模板，封装属性与方法。', b: 'class 名习惯用大驼峰，实例方法第一个参数是 self。' },
    '对象': { d: '类的实例，拥有各自的属性值，共享类定义的方法。', b: '对象与类不是一回事：类是图纸，对象是按图纸造出来的实例。' },
    'self': { d: '实例方法第一个形参，指向调用该方法的对象本身。', b: '它不是关键字，可改名但不建议；定义方法时不能漏写。' },
    '__init__': { d: '类的构造方法，在创建对象时自动调用，用于初始化实例属性。', b: '它不返回业务值，不要写 return 非 None 的值。' },
    '封装': { d: '把属性与实现细节收在类内部，通过方法控制访问；单下划线 _ 表示约定私有。', b: 'Python 的 _ 是约定而非强制访问控制。' },
    '继承': { d: '子类在 class 后的括号里写父类，复用并扩展父类属性与方法。', b: 'Python 支持多继承，但课程以单继承为主，避免过度复杂。' },
    '多态': { d: '不同对象对同一方法调用表现出各自行为，常配合继承与方法重写实现。', b: 'Python 是动态类型，多态更依赖“鸭子类型”。' },
    '模块': { d: '一个 .py 文件即一个模块，用 import 导入其中的函数、类与变量。', b: '模块名不要与标准库重名（如 random.py）。' },
    '包': { d: '含 __init__.py（或命名空间包）的目录，用于组织多层模块结构。', b: '包只是目录层级，不自动提供业务功能。' },
    'pip': { d: 'Python 包管理工具，安装第三方库如 pip install jieba，可配置国内镜像源。', b: 'pip 装到哪个库，取决于当前终端/PyCharm 所选解释器。' },
    'import': { d: '导入模块或模块成员的语句，如 import math 或 from decimal import Decimal。', b: '找不到模块通常是未安装或解释器选错，报 ModuleNotFoundError。' },
    'jieba': { d: '常用中文分词第三方库，第 9 章用于词频统计实训。', b: '它属于第三方库，使用前需 pip install 并核对解释器。' },
    'PyInstaller': { d: '把 Python 脚本打包为可执行文件的第三方工具，第 9 章介绍。', b: '打包仍需在目标平台校验依赖与资源文件路径。' },
    'unittest': { d: 'Python 标准库单元测试框架，第 10 章用于综合项目测试。', b: '测试用例覆盖已验证场景，不等于程序绝对无 bug。' }
  };

  /* ---------- 工具 ---------- */
  function get(key, fallback) { try { var v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; } }
  function set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function firstSentence(s) { var m = String(s).split(/[。！？\n]/); return (m[0] || '').trim(); }

  function tokenize(q) {
    var stop = ['的', '了', '和', '是', '在', '我', '你', '吗', '呢', '什', '么', '怎', '为', '如', '何', '请', '这', '那', '一', '下', '帮', '可', '以', '问', '题', '代', '码', '段'];
    var toks = [];
    (String(q).toLowerCase().match(/[a-z][a-z0-9@._#-]*/g) || []).forEach(function (w) { if (w.length > 1) toks.push(w); });
    var cn = String(q).replace(/[^\u4e00-\u9fa5]/g, '').replace(/[^\u4e00-\u9fa5]/g, '');
    for (var i = 0; i < cn.length - 1; i++) {
      var bg = cn.substr(i, 2);
      if (stop.indexOf(bg) === -1) toks.push(bg);
    }
    return toks.filter(function (t, i) { return toks.indexOf(t) === i; });
  }

  function pool() {
    return state.scope && state.scope !== 'all'
      ? KB.filter(function (x) { return 'ch' + x.ch === state.scope; })
      : KB;
  }
  function officialPool() {
    return state.scope && state.scope !== 'all'
      ? OKB.filter(function (x) { return 'ch' + x.ch === state.scope; })
      : OKB;
  }

  /* ---------- 多路召回：L1 官方库 + L2 教材库，L1 优先 ---------- */
  // 命中项带 level 字段：L1 官方权威 / L2 课程默认口径
  function retrieve(q, limit) {
    var toks = tokenize(q);
    if (!toks.length) return [];
    limit = limit || 3;
    var cur = state.context && state.context.ch;
    var all = pool().concat(officialPool());
    var ql = String(q).toLowerCase();
    // 问题里的英文专名（长度≥3，如 ability kit / arkts / deveco / api 26），用于 L1 整名精确匹配
    var proper = String(q).toLowerCase().match(/[a-z][a-z0-9 ]{2,18}/g) || [];
    return all.map(function (item) {
      var title = item.chapter + item.title + (item.doc_title || '');
      var tl = title.toLowerCase();
      var score = 0;
      toks.forEach(function (t) {
        if (title.indexOf(t) >= 0) score += 6;
        var c = item.text.split(t).length - 1;
        if (c > 0) score += Math.min(c, 4);
      });
      var isL1 = item.level === 'L1';
      // L1 标题整名精确匹配：英文专名或关键短语原样命中标题时强加权，确保官方指南被召回
      if (isL1) {
        proper.forEach(function (ph) {
          var p = ph.trim();
          if (p.length >= 3 && tl.indexOf(p) >= 0) score += 30;
        });
        // 版本说明类：明确问版本关系/基线/配套时才强加权；问"配置/安装/内存"让安装页凭标题精确命中胜出
        if (/api\s*\d/i.test(q) && /版本说明/.test(title) && /版本|配套|基线|关系|区别|下限|为什么用/.test(q) && !/配置|安装要求|内存|硬盘/.test(q)) score += 40;
        score = score * 1.15;          // 来源优先级：L1 官方 > L2 教材
      }
      if (cur && item.ch === cur) score = score * 1.5; // 当前单元加权
      return { item: item, score: score, level: isL1 ? 'L1' : 'L2' };
    }).filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, limit);
  }

  function firstOfficial(hits) {
    if (!hits) return null;
    for (var i = 0; i < hits.length; i++) if (hits[i].level === 'L1') return hits[i];
    return null;
  }
  function officialName(hit) {
    var it = hit && hit.item;
    if (!it) return '';
    return (it.doc_title || '官方文档') + (it.doc_section ? ' · ' + it.doc_section : '');
  }
  // 依据来源列表：把命中的 L1/L2 都列出，L1 在前
  function sourcesFromHits(hits, n) {
    n = n || 3;
    var out = [], seen = {};
    (hits || []).slice(0, n).forEach(function (h) {
      var nm = h.level === 'L1' ? officialName(h) : unitText(h.item.ch);
      var key = h.level + '|' + nm;
      if (!seen[key]) { seen[key] = 1; out.push(src(h.level, nm)); }
    });
    return out;
  }

  function excerpt(text, toks) {
    var pos = -1;
    for (var i = 0; i < toks.length; i++) {
      var p = text.indexOf(toks[i]);
      if (p >= 0) { pos = p; break; }
    }
    if (pos < 0) pos = 0;
    var start = Math.max(0, pos - 80);
    var end = Math.min(text.length, start + 420);
    return (start > 0 ? '…' : '') + text.slice(start, end).replace(/\s*\n\s*/g, ' ') + (end < text.length ? '…' : '');
  }

  /* ---------- 意图识别 ---------- */
  function classify(q) {
    if (/^(你好|您好|hi|hello|嗨)/i.test(q)) return 'greet';
    if (/练习|习题|出题|测一测/.test(q)) return 'practice';
    // 无法确定优先：明确说教材没有 / 官方也查不到
    if (/教材.*没有|查不到|找不到.*文档|完全没有|官方.*没有|怎么办.*没有/.test(q)) return 'unknown';
    // 报错优先级最高：显式报错词 / 英文错误文案 / 具体现象
    if (/报错|错误|异常|失败|跑不起来|缩进|语法错误|类型错误|越界|找不到模块|找不到文件|crash|error|exception|syntaxerror|indentationerror|nameerror|typeerror|valueerror|indexerror|keyerror|attributeerror|zerodivisionerror|filenotfounderror|modulenotfounderror|importerror|jsondecodeerror|recursionerror|unboundlocalerror|not found|invalid syntax/i.test(q)) return 'error';
    if (/Python ?[23]|版本|兼容|Python ?2|第三方库.*版本|pip.*版本|迁移/.test(q)) return 'version';
    if (/Django|Flask|FastAPI|Spring|Java ?Web|微服务|分布式|爬虫框架|深度学习|大模型开发|架构|高级|毕设|竞赛|选学/.test(q)) return 'scope';
    if (/写(个|一段|一|一版)|代码|示例|怎么写|帮我写|实现|存一个|存个|保存|发(个|一个).*请求/.test(q)) return 'code';
    // 概念：术语本身或概念问法
    if (/是什么|什么区别|有何区别|区别|概念|什么意思|管什么|为什么|分别管|还要加|和.*区别|与.*区别|[?？]$/.test(q)) {
      if (Object.keys(TERMS).some(function (t) { return q.indexOf(t) >= 0; })) return 'concept';
    }
    if (/是什么|什么区别|区别|概念|什么意思|管什么|为什么/.test(q)) return 'concept';
    return 'general';
  }

  function unitText(ch) {
    var u = ULINK[ch];
    return u ? '第 ' + ch + ' 章 · ' + u.title.replace(/^第\s*\d+\s*章\s*/, '') : ('第 ' + ch + ' 章');
  }

  function chunk(picks, n) { return picks.slice(0, n || 3); }

  /* ---------- 回答构造：统一五段结构 ---------- */
  function answer(o) {
    // o: {conclusion, steps, code, principle, sources, followups, fallback, askVersion, plain}
    return {
      role: 'assistant',
      conclusion: o.conclusion || '',
      steps: o.steps || [],
      code: o.code || null,
      principle: o.principle || '',
      sources: o.sources || [],       // [{level:'L2', name:'教材第10章'}]
      followups: o.followups || [],
      fallback: !!o.fallback,
      askVersion: !!o.askVersion,
      plain: o.plain || ''
    };
  }
  function src(level, name) { return { level: level, name: name }; }

  /* ---------- 各类分支回答 ---------- */
  function answerError(q, hits, toks) {
    var matched = ERRORS.filter(function (e) { return e.pat.test(q); });
    var askV = !/Python ?\d|版本|PyCharm|命令行|pip|解释器/i.test(q);
    var causes, fix, source, ch;

    if (matched.length) {
      var e = matched[0];
      causes = [e.cause];
      if (e.variant) causes.push(e.variant);
      fix = e.fix;
      source = e.src;
      ch = e.ch;
    } else if (hits.length) {
      causes = ['代码与最近改动的语句、缩进或变量名不一致', '解释器中未安装对应库，或运行目录与文件路径不匹配'];
      fix = '按报错四步法做最小复现，先贴完整报错原文与解释器版本';
      source = 'L2 · ' + unitText(hits[0].item.ch);
      ch = hits[0].item.ch;
    } else {
      // 报错库无匹配且教材无命中 → 走无法确定分支
      var kw = toks.filter(function (t) { return /[a-zA-Z]/.test(t); })[0] || '报错原文';
      return answer({
        conclusion: '无法确认这条报错，我没有可依据的教材条目。',
        steps: [
          '在 Python 3 官方文档检索「' + kw + '」',
          '按报错四步法做最小复现，在 PyCharm 控制台打印完整堆栈',
          '把完整报错原文与解释器版本贴回来再定位'
        ],
        sources: [src('L2', '教材常见异常与报错四步法')],
        followups: chunk(FOLLOWUPS.error),
        askVersion: true,
        fallback: true
      });
    }

    var m0 = matched.length ? matched[0] : null;
    var steps = [];
    steps.push('现象：' + (m0 ? m0.text : '记录报错原文与出现位置'));
    if (askV) steps.push('先确认：你的 Python 版本与运行环境（PyCharm / 命令行）？');
    causes.forEach(function (c, i) { steps.push('可能原因 ' + (i + 1) + '：' + c + ' → 验证：' + (i === 0 ? fix : '对照最近改动逐项排查')); });

    var code = null;
    var sn = null;
    if (/ModuleNotFoundError|ImportError|pip|模块/.test(q + (m0 ? m0.text : ''))) sn = SNIPPETS['HelloPython'];
    else if (/FileNotFoundError|open|文件/.test(q + (m0 ? m0.text : ''))) sn = SNIPPETS['文件读写'];
    else if (/JSONDecodeError|json|CSV/.test(q + (m0 ? m0.text : ''))) sn = SNIPPETS['文件读写'];
    else if (/try|except|异常|ValueError|ZeroDivisionError/.test(q + (m0 ? m0.text : ''))) sn = SNIPPETS['异常处理'];
    else if (/Decimal|浮点|精度/.test(q + (m0 ? m0.text : ''))) sn = SNIPPETS['Decimal金额'];
    if (sn) code = { file: sn.file, api: sn.api, code: sn.code, config: sn.config || '', src: sn.src };

    var srcs = [src((source.split(' · ')[0] || 'L2'), (source.split(' · ')[1] || source))];
    if (hits.length && (!ch || hits[0].item.ch === ch)) srcs.push(src('L2', unitText(hits[0].item.ch) + ' · ' + hits[0].item.title));

    var off = firstOfficial(hits);
    var principle = askV ? 'Python 与第三方库版本不同，同一报错的成因可能不同；先对齐解释器与运行环境。' : '';
    if (off) {
      // L1 官方 FAQ/限制：只标注得分最高的主文档，避免误召回的无关文档混入来源
      srcs.push(src('L1', officialName(off)));
      principle += (principle ? ' ' : '') + '官方「' + officialName(off) + '」：' + excerpt(off.item.text, toks);
      if (off.item.version) principle += '（官方标注：' + off.item.version + '）';
    }

    return answer({
      conclusion: firstSentence(m0 ? m0.cause : causes[0]).slice(0, 40) || '按教材排错法逐条定位。',
      steps: steps.slice(0, 3),
      code: code,
      principle: principle,
      sources: srcs,
      followups: chunk(FOLLOWUPS.error),
      askVersion: askV
    });
  }

  function answerVersion(q, hits, toks) {
    var v = VDIFFS.filter(function (d) { return q.indexOf(d.topic) >= 0 || d.topic.indexOf(q.trim()) >= 0; });
    var list = v.length ? v : VDIFFS.filter(function (d) { return /版本|兼容|Python|pip/.test(q); });
    if (!list.length) list = [VDIFFS[VDIFFS.length - 1]];

    var subject = list[0].topic;
    var conclusion = (subject === '版本基线口径' ? 'Python 3，版本以官网最新稳定版为准。' : (subject + ' 存在版本差异。')).slice(0, 40);
    var steps = [
      'Python 3（教材基线）：按教材写法在 PyCharm 中实现',
      '其他版本 / 旧依赖：' + (list[0].fix || '先核对解释器与依赖版本，再决定是否改写'),
      '并列两版写法，标注适用版本，不评判对错'
    ];
    var principle = list.map(function (d) { return d.text; }).join('；');
    var srcs = list.map(function (d) { var p = d.src.split(' · '); return src(p[0] || 'L2', p[1] || d.src); });

    var off = firstOfficial(hits);
    if (off) {
      // 官方标注的起始版本 = 「新版本变化」提示；与教材基线并列，不评判对错
      if (off.item.version) principle += '；官方标注起始版本：' + off.item.version;
      srcs.push(src('L1', officialName(off)));
    }

    return answer({
      conclusion: conclusion,
      steps: steps,
      principle: principle,
      sources: srcs,
      followups: chunk(FOLLOWUPS.version)
    });
  }

  function answerCode(q, hits, toks) {
    var sn = null;
    if (/Decimal|浮点|精度|金额/.test(q)) sn = SNIPPETS['Decimal金额'];
    else if (/文件|CSV|JSON|with|读写/.test(q)) sn = SNIPPETS['文件读写'];
    else if (/异常|try|except|捕获/.test(q)) sn = SNIPPETS['异常处理'];
    else if (/类|对象|class|__init__|继承/.test(q)) sn = SNIPPETS['类与对象'];
    else if (/分支|循环|for|while|九九|成绩/.test(q)) sn = SNIPPETS['流程控制'];
    else if (/print|Hello|第一个程序|输出/.test(q)) sn = SNIPPETS['HelloPython'];

    var code = null;
    var off = firstOfficial(hits);
    // L1 官方库自带可运行代码时优先采用，并标注官方文档与 API 版本
    if (off && off.item.code) {
      code = {
        file: '（参见官方文档示例）',
        api: off.item.version || 'Python 3（以官网最新稳定版为准）',
        code: off.item.code,
        config: '',
        src: 'L1 · ' + officialName(off)
      };
    } else if (sn) {
      code = { file: sn.file, api: sn.api, code: sn.code, config: sn.config || '', src: sn.src };
    }

    if (hits.length && !code) {
      // 从教材片段抽出一段代码作为依据（不改写原文）
      var t = hits[0].item.text;
      var cm = t.match(/(def |class |import |for |while |print\(|with open|try:)[\s\S]{0,300}/);
      if (cm) code = { file: '参照教材配套源码 ch' + String(hits[0].item.ch).padStart(2, '0'), api: 'Python 3（以官网最新稳定版为准）', code: cm[0].replace(/<[^>]+>/g, '').trim(), config: '', src: 'L2 · ' + unitText(hits[0].item.ch) };
    }

    var srcs = [];
    if (off) srcs.push(src('L1', officialName(off)));
    else if (code) srcs.push(src('L2', code.src.replace(/^L2\s*·\s*/, '')));
    else if (hits.length) srcs = sourcesFromHits(hits, 2);

    var principle = '';
    if (off) principle = '官方文档「' + officialName(off) + '」：' + excerpt(off.item.text, toks) + (off.item.version ? '（官方标注：' + off.item.version + '）' : '');
    else if (hits.length && !code) principle = '教材相关片段：' + excerpt(hits[0].item.text, toks);

    return answer({
      conclusion: (code ? (off ? '按官方文档给出可运行示例。' : '按教材口径给出可运行示例。') : '未找到可直接运行的代码示例。').slice(0, 40),
      steps: code ? [
        '复制上方代码到【' + code.file + '】',
        '核对版本：' + code.api,
        code.config ? ('配置依赖 / 环境：' + code.config) : '在 PyCharm 中运行验证'
      ] : [
        '把需求说具体：要实现什么功能、在哪个文件',
        '告诉我当前 Python 版本与运行环境（PyCharm / 命令行）',
        '或切到 DeepSeek 模式做开放问答'
      ],
      code: code,
      principle: principle,
      sources: srcs,
      followups: chunk(code ? FOLLOWUPS.code : FOLLOWUPS.general),
      fallback: !code
    });
  }

  function answerConcept(q, hits, toks) {
    // 术语匹配需最长优先，避免短词截断；
    // 同时支持"还要加 X 吗"这类追问——只要命中任一术语即按概念作答。
    var found = Object.keys(TERMS)
      .sort(function (a, b) { return b.length - a.length; })
      .filter(function (t) { return q.indexOf(t) >= 0; });
    var lines = [];
    var principle = '';
    found.forEach(function (t) {
      lines.push(t + '：' + TERMS[t].d + (TERMS[t].b && TERMS[t].b !== '—' ? ' 它不管：' + TERMS[t].b : ''));
    });

    var off = firstOfficial(hits);
    var srcs = [];
    if (off) {
      // L1 官方口径：可直接作为结论依据；与教材 L2 冲突时以 L1 为准
      principle = '官方文档「' + officialName(off) + '」：' + excerpt(off.item.text, toks);
      if (off.item.version) principle += '（官方标注：' + off.item.version + '）';
      srcs.push(src('L1', officialName(off)));
    } else if (hits.length) {
      principle = '教材原文参考：' + excerpt(hits[0].item.text, toks);
    }

    var chs = {};
    found.forEach(function (t) {
      if (/Python 3|解释器|PyCharm|print|变量|int|float|Decimal|str|bool|None|f-string|input|type|运算符|优先级|Qoder CN|DeepSeek|PEP 8/.test(t)) { chs[1] = 1; chs[2] = 1; }
      else if (/if|for|while|break|range|IndentationError/.test(t)) chs[3] = 1;
      else if (/切片|str|CSV|文本|UnicodeDecodeError/.test(t)) chs[4] = 1;
      else if (/列表|元组|字典|集合|推导式|IndexError|KeyError/.test(t)) chs[5] = 1;
      else if (/函数|参数|返回值|作用域|global|递归|docstring|lambda/.test(t)) chs[6] = 1;
      else if (/文件|with|CSV|JSON|异常|try-except|raise/.test(t)) chs[7] = 1;
      else if (/class|对象|self|__init__|封装|继承|多态/.test(t)) chs[8] = 1;
      else if (/模块|包|pip|import|jieba|PyInstaller/.test(t)) chs[9] = 1;
      else if (/unittest|测试|图书借阅/.test(t)) chs[10] = 1;
    });
    Object.keys(chs).forEach(function (c) { srcs.push(src('L2', unitText(+c))); });
    if (!srcs.length && hits.length) srcs = sourcesFromHits(hits, 2);

    var conclusion = firstSentence(lines[0] || '按教材口径解释。').slice(0, 40);
    var steps = lines.length ? lines : (hits.length ? ['教材/官方原文：' + excerpt((off || hits[0]).item.text, toks)] : ['换个说法再问一次']);

    return answer({
      conclusion: conclusion,
      steps: steps,
      principle: principle,
      sources: srcs,
      followups: chunk(FOLLOWUPS.concept)
    });
  }

  function answerScope(q) {
    var unit = /Django|Flask|FastAPI|Java ?Web|微服务|爬虫/.test(q) ? '模块一至模块五的语言与工程基础' : (/AI|大模型|毕设|竞赛/.test(q) ? '模块六综合实战与选修专题' : '相关模块');
    return answer({
      conclusion: '本教材未涉及，不建议照搬进课程工程。',
      steps: [
        '先看教材对应单元打基础（' + unit + '）',
        '确需实现时查 Python 官方文档对应章节，核对解释器与第三方库版本',
        '若属 1+X 高级内容，建议放到选修/竞赛专题'
      ],
      principle: RULES.CONSTANTS ? ('本书定位：' + RULES.CONSTANTS.cert) : '',
      sources: [src('L2', '教材编写提纲 / 课程学习指南')],
      followups: chunk(FOLLOWUPS.scope),
      fallback: true
    });
  }

  function answerFallback(q, toks) {
    var ctxLine = state.context ? ('当前在' + unitText(state.context.ch)) : '';
    // 连续两次未解决 → 追加转人工提示
    var unresolved = get(STORE_UNRESOLVED, 0) + 1;
    set(STORE_UNRESOLVED, unresolved);
    var kw = (toks || tokenize(q)).filter(function (t) { return /[a-zA-Z@]/.test(t); })[0] || '报错首句';
    var steps = [
      '在 Python 3 官方文档或所用框架文档检索关键词「' + kw + '」',
      '把问题说具体：含 Python 版本与完整报错原文（PyCharm / 命令行）',
      '查看左侧相关章节；仍无法解决建议转人工答疑'
    ];
    var extra = '';
    if (unresolved >= 2) {
      extra = '连续两次未解决：建议转人工答疑，或到教材对应单元做实训任务。';
      set(STORE_UNRESOLVED, 0);
    }
    var rel = state.context && ULINK[state.context.ch]
      ? [src('L2', unitText(state.context.ch))]
      : [src('L2', '教材常见异常与报错四步法')];

    return answer({
      conclusion: (ctxLine ? ctxLine + '，' : '') + '未检索到匹配内容，我不能凭记忆编造。',
      steps: steps,
      principle: extra,
      sources: rel.concat([src('L2', '教材常见异常与报错四步法')]),
      followups: chunk(FOLLOWUPS.general).concat(['转人工答疑']),
      fallback: true
    });
  }

  /* ---------- 本地回答总入口 ---------- */
  function localAnswer(q) {
    var toks = tokenize(q);
    var hits = retrieve(q, 3);
    var intent = classify(q);

    if (intent === 'greet') return answer({
      conclusion: '你好，我在。按教材口径帮你把代码跑起来。',
      steps: [
        '问概念：列表和字典有什么区别？',
        '问代码：写一个用 Decimal 精确计算金额的最小示例',
        '问报错：把报错原文贴给我，我先确认 Python 版本与运行环境'
      ],
      sources: [src('L2', '本地教材索引 · 10 章 80 节')],
      followups: ['我这个报错怎么办', '这段代码怎么写', '这个概念没听懂']
    });

    if (intent === 'practice') {
      var srcItem = (hits[0] && hits[0].item) || pool()[Math.floor(Math.random() * pool().length)];
      if (!srcItem) return answerFallback(q);
      return answer({
        conclusion: '练习（' + unitText(srcItem.ch) + ' · ' + srcItem.title + '）',
        steps: [
          '用自己的话说：本节要解决的核心问题是什么？',
          '写出一个能验证理解的最小操作或代码片段',
          '若结果与预期不同，先检查哪三处？'
        ],
        sources: [src('L2', unitText(srcItem.ch) + ' · ' + srcItem.title)],
        followups: ['给我参考答案思路', '这题对应哪个实训任务', '换一章出题']
      });
    }

    if (intent === 'unknown') return answer({
      conclusion: '无法确认，教材与已入库资料都无法支撑结论。',
      steps: [
        '给出官方文档检索关键词，例如报错首句或异常名',
        '按报错四步法做最小复现，在 PyCharm 控制台打印完整堆栈',
        '把完整报错与 Python 版本贴回来；仍无法解决建议转人工答疑'
      ],
      sources: [src('L2', '教材常见异常与报错四步法')],
      followups: chunk(FOLLOWUPS.error),
      askVersion: true,
      fallback: true
    });
    if (intent === 'error') return answerError(q, hits, toks);
    if (intent === 'version') return answerVersion(q, hits, toks);
    if (intent === 'code') return answerCode(q, hits, toks);
    if (intent === 'scope') return answerScope(q);
    if (intent === 'concept') return answerConcept(q, hits, toks);

    // general / 兜底
    if (hits.length) {
      var g = answerConcept(q, hits, toks);
      // 用教材片段首句做结论时，去掉省略号前缀，避免"…"开头
      g.conclusion = (firstSentence(excerpt(hits[0].item.text, toks)).replace(/^…/, '').slice(0, 40)) || '在教材里找到相关内容。';
      return g;
    }
    return answerFallback(q);
  }

  /* ---------- 回答转纯文本（复制/历史兼容） ---------- */
  function toPlain(a) {
    if (a.plain) return a.plain;
    var out = [];
    if (a.conclusion) out.push('【结论】' + a.conclusion);
    if (a.code) {
      out.push('【代码 · ' + a.code.api + '】');
      out.push('【文件路径】' + a.code.file);
      out.push(a.code.code);
      if (a.code.config) out.push('【配置】' + a.code.config);
    }
    if (a.steps && a.steps.length) {
      out.push('【操作】');
      a.steps.forEach(function (s, i) { out.push((i + 1) + '. ' + s); });
    }
    if (a.principle) out.push('【依据】' + a.principle);
    if (a.sources && a.sources.length) {
      out.push('【来源】' + a.sources.map(function (s) { return s.level + ' ' + s.name; }).join('；'));
    }
    if (a.followups && a.followups.length) out.push('【追问】' + a.followups.join(' / '));
    return out.join('\n');
  }

  /* ---------- 消息渲染 ---------- */
  function clearWelcome() { var w = logEl.querySelector('.welcome'); if (w) w.remove(); }

  function renderWelcome() {
    var onboarded = get(STORE_ONBOARD, false);
    var cards = [
      { q: '运行程序报 IndentationError，怎么定位？', label: '我这个报错怎么办', ico: '#' },
      { q: '帮我写一个用 Decimal 精确计算金额的最小示例', label: '这段代码怎么写', ico: '#' },
      { q: '列表和字典有什么区别？', label: '这个概念没听懂', ico: '#' }
    ];
    var html = '<div class="welcome"><div class="w-ico"><svg><use href="#ai-spark"/></svg></div>' +
      '<h2>今天想学点什么？</h2>' +
      '<p>以教材（L2）80 节为默认口径；结论 → 代码 → 操作 → 来源 → 追问，五段到位，不凭记忆编造。</p>';
    if (!onboarded) {
      html += '<div class="onboard" role="group" aria-label="场景入口">';
      cards.forEach(function (c, i) {
        html += '<button type="button" class="onboard-card" data-q="' + esc(c.q) + '"><span class="oc-n">0' + (i + 1) + '</span><b>' + esc(c.label) + '</b><small>点击直接提问</small></button>';
      });
      html += '</div>';
    } else {
      html += '<div class="welcome-hint">输入问题，或用左侧"快捷提问"开始。</div>';
    }
    html += '</div>';
    logEl.innerHTML = html;
  }

  function bubbleHTML(a) {
    if (a.plain) return '<div class="bubble">' + esc(a.plain).replace(/\n/g, '<br>') + '</div>';
    var h = '<div class="bubble structured">';
    if (a.conclusion) h += '<div class="ans-conclusion"><span class="ans-tag">结论</span>' + esc(a.conclusion) + '</div>';

    if (a.code) {
      h += '<div class="code-wrap">';
      h += '<div class="code-head"><span class="code-path">' + esc(a.code.file) + '</span><span class="code-api">' + esc(a.code.api) + '</span><button type="button" class="code-copy" data-copy-code aria-label="复制代码">复制</button></div>';
      h += '<pre class="code-block"><code>' + esc(a.code.code) + '</code></pre>';
      if (a.code.config) h += '<div class="code-config">依赖与环境配置：' + esc(a.code.config) + '</div>';
      h += '</div>';
    }

    if (a.steps && a.steps.length) {
      h += '<ol class="ans-steps">';
      a.steps.forEach(function (s) { h += '<li>' + esc(s) + '</li>'; });
      h += '</ol>';
    }

    if (state.depth === 'detail' && a.principle) h += '<div class="ans-principle"><span class="ans-tag">原理/依据</span>' + esc(a.principle) + '</div>';
    if (state.depth === 'detail' && a.code && a.code.src) h += '<div class="ans-principle"><span class="ans-tag">代码出处</span>' + esc(a.code.src) + '</div>';

    if (a.sources && a.sources.length) {
      h += '<div class="src-list">';
      a.sources.forEach(function (s) {
        h += '<span class="src-chip"><i class="lv ' + esc((RULES.SOURCE_LEVELS[s.level] || {}).cls || 'l2') + '">' + esc(s.level) + '</i>' + esc(s.name) + '</span>';
      });
      h += '</div>';
    }

    if (a.followups && a.followups.length) {
      h += '<div class="followups" role="group" aria-label="追问建议"><span class="fu-label">你可以接着问</span>';
      a.followups.forEach(function (f) { h += '<button type="button" class="fu-chip" data-q="' + esc(f) + '">' + esc(f) + '</button>'; });
      h += '</div>';
    }

    h += '<div class="fb-bar" role="group" aria-label="回答反馈"><span class="fb-label">这条回答</span>' +
      '<button type="button" class="fb-btn" data-fb="up" aria-label="有用">有用</button>' +
      '<button type="button" class="fb-btn" data-fb="down" aria-label="无用">无用</button>' +
      '<span class="fb-reasons" hidden><button type="button" data-reason="答案错">答案错</button><button type="button" data-reason="看不懂">看不懂</button><button type="button" data-reason="跑不起来">跑不起来</button><button type="button" data-reason="答非所问">答非所问</button></span>' +
      '</div>';
    h += '</div>';
    return h;
  }

  function renderMessage(msg, animate) {
    clearWelcome();
    var wrap = document.createElement('div');
    wrap.className = 'msg ' + (msg.role === 'user' ? 'user' : 'ai');
    var av = document.createElement('span');
    av.className = 'msg-av';
    av.textContent = msg.role === 'user' ? '我' : 'AI';
    var body = document.createElement('div');
    body.className = 'msg-body';
    var who = document.createElement('div');
    who.className = 'msg-name';
    who.textContent = msg.role === 'user' ? '我' : (state.mode === 'local' ? '课程助学智能体' : 'DeepSeek');
    body.appendChild(who);

    var bubbleHolder = document.createElement('div');
    if (msg.role === 'assistant') {
      bubbleHolder.innerHTML = bubbleHTML(msg); // 结构化渲染
    } else {
      var ub = document.createElement('div');
      ub.className = 'bubble';
      ub.textContent = msg.text || '';
      bubbleHolder.appendChild(ub);
    }
    body.appendChild(bubbleHolder);

    if (!animate) wrap.style.animation = 'none';
    wrap.appendChild(av);
    wrap.appendChild(body);
    logEl.appendChild(wrap);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function pushMessage(msg) {
    state.history.push(msg);
    if (state.history.length > 60) state.history = state.history.slice(-60);
    set(STORE_CHAT, state.history);
    if (msg.role === 'assistant') state.lastAnswer = msg;
    renderMessage(msg, true);
  }

  function showTyping() {
    clearWelcome();
    var wrap = document.createElement('div');
    wrap.className = 'msg ai';
    wrap.innerHTML = '<span class="msg-av">AI</span><div class="msg-body"><div class="bubble"><span class="typing"><i></i><i></i><i></i></span></div></div>';
    logEl.appendChild(wrap);
    logEl.scrollTop = logEl.scrollHeight;
    return wrap;
  }
  function removeTyping(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }

  /* ---------- 反馈闭环 ---------- */
  function saveFeedback(kind, reason) {
    var fb = get(STORE_FB, []);
    fb.push({
      kind: kind,
      reason: reason || '',
      time: Date.now(),
      mode: state.mode,
      unit: state.context ? state.context.ch : null,
      q: (state.history.filter(function (m) { return m.role === 'user'; }).pop() || {}).text || ''
    });
    if (fb.length > 200) fb = fb.slice(-200);
    set(STORE_FB, fb);
  }

  /* ---------- 代码块复制 ---------- */
  function copyCode(btn) {
    var wrap = btn.closest('.code-wrap');
    var code = wrap && wrap.querySelector('code');
    if (!code) return;
    var txt = code.textContent;
    var done = function () { var o = btn.textContent; btn.textContent = '已复制 ✓'; setTimeout(function () { btn.textContent = o; }, 1600); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(txt).then(done, fallback);
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt; ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(ta);
    }
  }

  /* ---------- 上下文感知 ---------- */
  function loadContext() {
    var c = get(STORE_CTX, null);
    state.context = c && c.ch ? c : null;
    if (!ctxChip) return;
    if (state.context) {
      ctxChip.hidden = false;
      ctxChip.textContent = '当前：第 ' + state.context.ch + ' 章 · ' + (state.context.lesson || state.context.chapter || '').replace(/^第\s*\d+\s*章\s*/, '').slice(0, 18);
    } else {
      ctxChip.hidden = true;
    }
  }

  function contextBlock() {
    if (!state.context) return '（尚未读取到当前单元，按全书教材口径作答）';
    return '学生当前所在：第 ' + state.context.ch + ' 章 · ' + (state.context.lesson || '') + '（' + (state.context.chapter || '') + '）。优先对齐该单元知识范围；跨单元时提示"这属于第 X 单元内容"。';
  }

  /* ---------- DeepSeek（注入系统提示词 + 上下文 + 教材片段） ---------- */
  function getSettings() {
    return get(STORE_SET, { key: '', url: 'https://api.deepseek.com/v1/chat/completions', model: 'deepseek-chat' });
  }
  function deepSeekAnswer(q) {
    var cfg = getSettings();
    if (!cfg.key) {
      pushMessage(answer({
        conclusion: '还没有填写 DeepSeek API Key。',
        steps: ['点右上角设置按钮填写 Key', '或切回本地智能体离线使用', 'Key 只保存在本浏览器，不上传'],
        sources: [src('L2', 'AI 加油站设置')],
        followups: ['本地模式能答这个问题吗', '如何获取 DeepSeek Key']
      }));
      return;
    }
    var hits = retrieve(q, 5);
    var l1 = hits.filter(function (h) { return h.level === 'L1'; }).map(function (h) {
      return '【L1 官方 · ' + officialName(h) + '】' + h.item.text.slice(0, 800);
    }).join('\n\n');
    var ctx = hits.filter(function (h) { return h.level !== 'L1'; }).map(function (h) {
      return '【L2 教材 · 第 ' + h.item.ch + ' 章 ' + h.item.title + '】' + h.item.text.slice(0, 700);
    }).join('\n\n');
    var sysL1 = '\n\n# 官方文档片段（L1，权威，可直引并注明文档名与章节）\n' + (l1 || '（本次未命中 L1 官方片段；不得虚构 API，需声明不确定）');
    var system = SYS + '\n\n# 当前上下文\n' + contextBlock() + '\n\n# 教材片段（L2，默认口径）\n' + (ctx || '（当前范围未检索到片段）') + sysL1;
    var payload = {
      model: cfg.model || 'deepseek-chat',
      messages: [{ role: 'system', content: system }, { role: 'user', content: q }],
      temperature: 0.3,
      stream: false
    };
    var typing = showTyping();
    sendBtn.disabled = true;
    fetch(cfg.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
      body: JSON.stringify(payload)
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('HTTP ' + r.status + '：' + t.slice(0, 160)); });
      return r.json();
    }).then(function (data) {
      removeTyping(typing);
      var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      pushMessage({
        role: 'assistant',
        plain: text || '接口返回内容为空，请重试。'
      });
    }).catch(function (err) {
      removeTyping(typing);
      pushMessage(answer({
        conclusion: '调用失败：' + err.message.slice(0, 40),
        steps: ['若为 CORS/网络错误，本地文件直连接口常被拦截', '改用自建代理地址，或切回本地智能体', '把问题用本地模式再问一次'],
        sources: [src('L2', 'AI 加油站设置')],
        followups: ['切回本地智能体', '如何配置代理']
      }));
    }).finally(function () { sendBtn.disabled = false; });
  }

  /* ---------- 发送 ---------- */
  function send(q) {
    q = (q || '').trim();
    if (!q || sendBtn.disabled) return;
    set(STORE_ONBOARD, true);
    if (ctxChip) ctxChip.hidden = true; // 首问后收起，节省空间
    pushMessage({ role: 'user', text: q });
    inputEl.value = '';
    countEl.textContent = '0 字';
    if (state.mode === 'deepseek') {
      deepSeekAnswer(q);
    } else {
      var typing = showTyping();
      setTimeout(function () {
        removeTyping(typing);
        pushMessage(localAnswer(q));
      }, 420);
    }
  }

  /* ---------- 事件绑定 ---------- */
  logEl.addEventListener('click', function (e) {
    var cbtn = e.target.closest('[data-copy-code]');
    if (cbtn) { copyCode(cbtn); return; }

    var onboard = e.target.closest('.onboard-card');
    if (onboard) { send(onboard.dataset.q); return; }

    var fu = e.target.closest('.fu-chip');
    if (fu) { send(fu.dataset.q); return; }

    var fb = e.target.closest('.fb-btn[data-fb]');
    if (fb) {
      var bar = fb.closest('.fb-bar');
      if (fb.dataset.fb === 'up') {
        saveFeedback('up');
        fb.textContent = '已收到，谢谢反馈';
        bar.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      } else {
        var reasons = bar.querySelector('.fb-reasons');
        if (reasons) reasons.hidden = false;
      }
      return;
    }

    var reason = e.target.closest('.fb-reasons button[data-reason]');
    if (reason) {
      saveFeedback('down', reason.dataset.reason);
      var bar2 = reason.closest('.fb-bar');
      if (bar2) bar2.innerHTML = '<span class="fb-done">已记录：' + esc(reason.dataset.reason) + '，将用于知识库补录</span>';
      return;
    }
  });

  document.querySelectorAll('.depth').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.depth = btn.dataset.depth;
      set(STORE_DEPTH, state.depth);
      document.querySelectorAll('.depth').forEach(function (x) {
        var on = x === btn;
        x.classList.toggle('active', on);
        x.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  });

  /* ---------- 模式 / 范围 / 历史 ---------- */
  function initScope() {
    var chapters = [];
    KB.forEach(function (x) {
      if (!chapters.some(function (c) { return c.n === x.ch; })) chapters.push({ n: x.ch, title: x.chapter });
    });
    chapters.forEach(function (c) {
      var o = document.createElement('option');
      o.value = 'ch' + c.n;
      o.textContent = '第 ' + c.n + ' 章 · ' + c.title.slice(0, 16);
      scopeEl.appendChild(o);
    });
    scopeEl.addEventListener('change', function () {
      state.scope = scopeEl.value;
      updateStatus();
    });
  }

  function updateStatus() {
    statusEl.textContent = state.mode === 'local'
      ? (state.scope === 'all'
          ? '本地知识库 · 80 节教材 + 16 类高频异常已就绪'
          : '本地知识库 · 第 ' + state.scope.slice(2) + ' 章教材')
      : 'DeepSeek · 已注入系统提示词 + L2 教材上下文';
  }

  function initHistory() {
    var h = get(STORE_CHAT, []);
    if (h.length) {
      h.forEach(function (m) { renderMessage(m, false); });
      state.history = h;
    } else {
      renderWelcome();
    }
  }

  document.querySelectorAll('.mode').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.mode').forEach(function (x) {
        x.classList.remove('active'); x.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active'); btn.setAttribute('aria-selected', 'true');
      state.mode = btn.dataset.mode;
      nameEl.textContent = state.mode === 'local' ? '课程助学智能体' : 'DeepSeek 助学智能体';
      updateStatus();
    });
  });

  document.getElementById('promptList').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-q]');
    if (!b) return;
    set(STORE_ONBOARD, true);
    send(b.dataset.q);
  });

  formEl.addEventListener('submit', function (e) { e.preventDefault(); send(inputEl.value); });
  inputEl.addEventListener('input', function () { countEl.textContent = inputEl.value.length + ' 字'; });
  inputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(inputEl.value); }
  });

  document.getElementById('clearChat').addEventListener('click', function () {
    if (state.history.length && !confirm('确定清空当前对话？')) return;
    state.history = [];
    set(STORE_CHAT, []);
    renderWelcome();
  });

  document.getElementById('copyLast').addEventListener('click', function () {
    var last = state.history.slice().reverse().find(function (m) { return m.role === 'assistant'; });
    if (!last) return;
    var txt = last.plain || toPlain(last);
    var ta = document.createElement('textarea');
    ta.value = txt; ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  });

  /* ---------- 设置弹窗 ---------- */
  function openModal() {
    var cfg = getSettings();
    document.getElementById('dsKey').value = cfg.key || '';
    document.getElementById('dsUrl').value = cfg.url || 'https://api.deepseek.com/v1/chat/completions';
    document.getElementById('dsModel').value = cfg.model || 'deepseek-chat';
    modalEl.hidden = false;
  }
  document.getElementById('settingsBtn').addEventListener('click', openModal);
  document.getElementById('closeSettings').addEventListener('click', function () { modalEl.hidden = true; });
  modalEl.addEventListener('click', function (e) { if (e.target === modalEl) modalEl.hidden = true; });
  document.getElementById('saveSettings').addEventListener('click', function () {
    set(STORE_SET, {
      key: document.getElementById('dsKey').value.trim(),
      url: document.getElementById('dsUrl').value.trim() || 'https://api.deepseek.com/v1/chat/completions',
      model: document.getElementById('dsModel').value.trim() || 'deepseek-chat'
    });
    modalEl.hidden = true;
    updateStatus();
  });
  document.getElementById('resetSettings').addEventListener('click', function () {
    set(STORE_SET, { key: '', url: 'https://api.deepseek.com/v1/chat/completions', model: 'deepseek-chat' });
    openModal();
  });

  /* ---------- 主题 ---------- */
  function applyTheme() {
    var u = /[?&]theme=(dark|light)/.exec(location.search);
    var t = u ? u[1] : null;
    if (!t) { try { t = localStorage.getItem('py-theme'); } catch (e) {} }
    document.documentElement.dataset.theme = (t === 'dark' || t === 'light') ? t : 'light';
  }
  applyTheme();
  document.getElementById('themeToggleAI').addEventListener('click', function () {
    var d = document.documentElement.dataset.theme === 'dark';
    document.documentElement.dataset.theme = d ? 'light' : 'dark';
    try { localStorage.setItem('py-theme', d ? 'light' : 'dark'); } catch (e) {}
  });

  /* ---------- 初始化 ---------- */
  initScope();
  loadContext();
  updateStatus();
  initHistory();

  // 供自动化验收调用（只读，不改变产品行为）
  window.__AI_LAB__ = {
    localAnswer: localAnswer,
    classify: classify,
    retrieve: retrieve,
    getRules: function () { return RULES; },
    getOfficialKB: function () { return OKB; },
    state: state
  };
})();
