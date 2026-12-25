# ch07 · 第 7 章：文件操作与异常处理

《Python编程基础》配套代码 · **每章一个独立 PyCharm 项目** · 正文已按 8 段式体例完整撰写

## 项目说明
文本/CSV/JSON 读写、try-except-else-finally、自定义异常与调试排错。

## 完成状态
- ✅ 9 个脚本全部实跑通过，退出码 0、无 stderr
- ✅ 源码与教材正文代码块逐字符一致，带 Python 语法着色
- ✅ 运行结果取自实机输出，可直接对照教材验收

## 环境
- Python 3.13.x（3.10 及以上均可运行）
- PyCharm 社区版 / 教育版
- 依赖：无（仅标准库）

## 打开方式
1. PyCharm → File → Open → 选择本目录 `ch07`
2. 配置解释器（PyCharm 会自动提示创建 venv）
3. 右键 `src/` 下的脚本 → Run

## 目录结构
```
ch07/
├── README.md
├── requirements.txt
└── src/
    ├── lab_expense_ledger.py
    ├── t7_1_file_rw.py
    ├── t7_2_append.py
    ├── t7_3_csv.py
    ├── t7_4_json.py
    ├── t7_5_except.py
    ├── t7_6_custom_exc.py
    ├── t7_7_debug.py
    └── t7_8_manager.py
```

## 教材正文
打开 `../Python编程基础-第7章.html`，8 段式完整正文含学习目标、情境导入、知识储备、任务实施、课堂实训、AI 加油站、本章小结与课后习题。

## 双 AI 使用提醒
- 代码辅助：Qoder CN（生成后必须逐行读懂）
- 智能答疑：DeepSeek（先贴报错原文与相关代码）
- 红线：不代写、不泄密、不盲信
