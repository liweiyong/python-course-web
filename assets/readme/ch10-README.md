# ch10 · 第 10 章综合实战：图书借阅管理系统

《Python编程基础》全书唯一综合项目 · 14 学时 · 7 轮迭代 · 含**必做** AI 问答助手模块

## 环境
- Python 3.13.x（以官网最新稳定版为准）
- PyCharm 社区版 / 教育版
- 依赖：`openai>=1.0.0`（可选，不装也能跑，AI 助手自动降级为本地模拟）

## 打开与运行
1. PyCharm → File → Open → 选择本目录 `ch10`
2. 配置解释器；如提示安装依赖：`pip install -r requirements.txt`
3. 右键 `main.py` → Run
4. 退出时自动保存数据到 `data/library.json`

## 项目结构（对应迭代 10-1 至 10-7）
```
ch10/
├── main.py              # 菜单入口 + 函数分派（10-3）
├── ai_assistant.py      # AI 问答助手【必做】（10-7 拓展转必做）
├── requirements.txt
├── model/               # 领域实体（10-2 领域建模）
│   ├── book.py          # Book：借出/归还/序列化
│   ├── reader.py        # Reader：读者信息
│   └── record.py        # Record：借阅记录、逾期判断
├── service/
│   └── library.py       # 业务规则 + JSON 持久化（10-4、10-5）
├── data/
│   └── library.json     # 运行时生成，脱敏教学数据
└── tests/
    └── test_library.py  # 10 个自动化用例（10-6）
```

## AI 问答助手（必做）安全约定
1. **密钥只从环境变量读取**：`export DEEPSEEK_API_KEY="你的密钥"`，严禁硬编码进源码
2. **不提交密钥**：提交仓库前确认源码中无任何真实密钥
3. **不泄密**：不把真实隐私数据发给 AI，演示只用教材脱敏样例
4. **可离线降级**：未安装 `openai` 或未配置密钥时，自动使用本地模拟答案，课堂无网络也能演示
5. **人工验证**：AI 给的答案必须人工核对后才作为交付物

## 实跑验证结果（Python 3.13.12，2026-12-05）
- 单元测试：`python -m unittest discover -s tests -v` → **10 个用例全部通过**
- 主流程冒烟：入库 → 登记 → 借书 → 统计 → AI 问答 → 保存，全程通过
- 覆盖校验：重复书号、重复借书、无书可借、未借先还、持久化往返、密钥不泄漏

## 交付物清单（G5 交付关）
- [x] 可运行源码（main.py + model/ + service/ + ai_assistant.py）
- [x] 数据文件（data/library.json，脱敏）
- [x] README（本文件）
- [x] 测试报告（10 个用例）
- [ ] 运行截图（学生补充）
- [ ] 《AI 协作复盘》500 字（学生补充，固定四段结构）
