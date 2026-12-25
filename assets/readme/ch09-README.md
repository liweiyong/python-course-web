# ch09 · 第 9 章：模块、包与第三方库

《Python编程基础》配套代码 · **每章一个独立 PyCharm 项目** · 正文已按 8 段式体例完整撰写

## 项目说明
标准库、自定义模块、包结构、jieba 分词与 PyInstaller 打包清单。

## 完成状态
- ✅ 6 个脚本全部实跑通过，退出码 0、无 stderr
- ✅ 源码与教材正文代码块逐字符一致，带 Python 语法着色
- ✅ 运行结果取自实机输出，可直接对照教材验收

## 环境
- Python 3.13.x（3.10 及以上均可运行）
- PyCharm 社区版 / 教育版
- 依赖：jieba>=0.42.1
- 安装：`pip install -r requirements.txt`（未安装时代码自动降级，课堂可演示）

## 打开方式
1. PyCharm → File → Open → 选择本目录 `ch09`
2. 配置解释器（PyCharm 会自动提示创建 venv）
3. 右键 `src/` 下的脚本 → Run

## 目录结构
```
ch09/
├── README.md
├── requirements.txt
└── src/
    ├── lab_word_freq.py
    ├── t9_1_stdlib.py
    ├── t9_2_modules.py
    ├── t9_3_thirdparty.py
    ├── t9_4_package.py
    └── t9_5_delivery.py
```

## 教材正文
打开 `../Python编程基础-第9章.html`，8 段式完整正文含学习目标、情境导入、知识储备、任务实施、课堂实训、AI 加油站、本章小结与课后习题。

## 双 AI 使用提醒
- 代码辅助：Qoder CN（生成后必须逐行读懂）
- 智能答疑：DeepSeek（先贴报错原文与相关代码）
- 红线：不代写、不泄密、不盲信
