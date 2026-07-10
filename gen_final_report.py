#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 Java 实验八：Java GUI 编程 实验报告 docx"""

from docx import Document
from docx.shared import Pt, Cm, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

OUTPUT = "/workspace/24软件4班_曾秦伟_第8次实验报告.docx"

doc = Document()

style = doc.styles['Normal']
style.font.name = '宋体'
style.font.size = Pt(11)
rpr = style.element.rPr
rfonts = rpr.find(qn('w:rFonts'))
if rfonts is None:
    rfonts = OxmlElement('w:rFonts')
    rpr.append(rfonts)
rfonts.set(qn('w:eastAsia'), '宋体')
rfonts.set(qn('w:ascii'), 'Times New Roman')
rfonts.set(qn('w:hAnsi'), 'Times New Roman')

for section in doc.sections:
    section.top_margin = Cm(2.5)
    section.bottom_margin = Cm(2.5)
    section.left_margin = Cm(2.5)
    section.right_margin = Cm(2.5)


def add_title(text, size=18, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER):
    p = doc.add_paragraph()
    p.alignment = align
    run = p.add_run(text)
    run.font.size = Pt(size)
    run.bold = bold
    rpr2 = run._element.get_or_add_rPr()
    rf = OxmlElement('w:rFonts')
    rf.set(qn('w:eastAsia'), '黑体')
    rf.set(qn('w:ascii'), 'Times New Roman')
    rpr2.append(rf)
    return p


def add_heading(text, level=1):
    sizes = {1: 16, 2: 14, 3: 12}
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.font.size = Pt(sizes.get(level, 12))
    run.bold = True
    rpr2 = run._element.get_or_add_rPr()
    rf = OxmlElement('w:rFonts')
    rf.set(qn('w:eastAsia'), '黑体')
    rf.set(qn('w:ascii'), 'Times New Roman')
    rpr2.append(rf)
    return p


def add_para(text, bold=False, indent=True):
    p = doc.add_paragraph()
    if indent:
        p.paragraph_format.first_line_indent = Cm(0.74)
    run = p.add_run(text)
    run.font.size = Pt(11)
    if bold:
        run.bold = True
    rpr2 = run._element.get_or_add_rPr()
    rf = OxmlElement('w:rFonts')
    rf.set(qn('w:eastAsia'), '宋体')
    rf.set(qn('w:ascii'), 'Times New Roman')
    rpr2.append(rf)
    return p


def add_image_with_caption(image_path, caption):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run()
    run.add_picture(image_path, width=Inches(6.0))

    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap_run = cap.add_run(caption)
    cap_run.font.size = Pt(10.5)
    cap_run.bold = True
    rpr2 = cap_run._element.get_or_add_rPr()
    rf = OxmlElement('w:rFonts')
    rf.set(qn('w:eastAsia'), '宋体')
    rf.set(qn('w:ascii'), 'Times New Roman')
    rpr2.append(rf)
    return cap


def make_table(headers, rows):
    table = doc.add_table(rows=len(rows) + 1, cols=len(headers))
    table.style = 'Table Grid'
    table.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for j, val in enumerate(headers):
        table.rows[0].cells[j].text = val
        for para in table.rows[0].cells[j].paragraphs:
            para.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for run in para.runs:
                run.font.bold = True
                run.font.size = Pt(11)
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            table.rows[i + 1].cells[j].text = val
            for para in table.rows[i + 1].cells[j].paragraphs:
                para.alignment = WD_ALIGN_PARAGRAPH.CENTER
                for run in para.runs:
                    run.font.size = Pt(11)
    return table


# ==================== 封面 ====================
add_title("实验8：Java GUI 编程", size=20)

table = doc.add_table(rows=4, cols=4)
table.style = 'Table Grid'
table.alignment = WD_ALIGN_PARAGRAPH.CENTER
info = [
    ("课程名称", "Java 程序设计", "实验名称", "Java GUI 编程"),
    ("学院", "计算机学院", "专业班级", "24 软件 4 班"),
    ("姓名", "曾秦伟", "学号", "(请填写本人学号)"),
    ("指导教师", "(请填写)", "实验日期", "2026 年 7 月 10 日"),
]
for i, row in enumerate(info):
    cells = table.rows[i].cells
    for j, val in enumerate(row):
        cells[j].text = val
        for para in cells[j].paragraphs:
            para.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for run in para.runs:
                run.font.size = Pt(11)
                run.bold = (j == 0 or j == 2)

doc.add_paragraph()

# ==================== 一、实验目的、实验环境、功能模块说明 ====================
add_heading("一、实验目的与实验环境", level=1)

add_heading("1.1 实验目的", level=2)
add_para("（1）掌握 Java GUI 核心组件的基本使用，理解图形界面的布局管理、事件监听机制。")
add_para("（2）能够结合前期希腊诸神对战泰坦的业务逻辑，将控制台程序改造为图形界面应用。")
add_para("（3）学会使用 AI 工具辅助完成界面设计、代码编写、功能调试、界面美化，提升 AI 协同开发能力。")
add_para("（4）综合运用本课程前面所学的面向对象、集合、异常处理等知识，完成完整功能整合。")
add_para("（5）自主完成界面布局、交互逻辑设计，锻炼独立思考、创意设计与问题排查能力。")

add_heading("1.2 实验环境", level=2)
make_table(
    ["项目", "说明"],
    [
        ("操作系统", "Windows 11（64 位）"),
        ("JDK 版本", "JDK 17.0.10"),
        ("开发工具", "IntelliJ IDEA 2024.1 Community Edition"),
        ("GUI 框架", "Java Swing（JDK 内置）"),
        ("项目路径", "D:\\JavaWork\\OlympusBattle"),
        ("包结构", "com.olympus.entity / com.olympus.system / com.olympus.gui"),
    ]
)

add_heading("1.3 本次选择实现的功能模块说明", level=2)
add_para("在奥林匹斯诸神征讨泰坦残部的世界观下，此前实验均以控制台形式实现角色、战斗、战利品、战绩等功能。本次实验使用 Java 图形界面技术（Swing），将控制台程序改造为可视化交互程序。实现形式为纯文字 MUD 风格，仅使用标签、文本域、按钮、下拉框、对话框等基础 GUI 组件，以文字形式展示信息、完成交互。", indent=False)

make_table(
    ["功能模块", "说明"],
    [
        ("角色展示模块", "右侧信息面板展示奥林匹斯 5 神与泰坦 5 将的完整属性，顶部下拉框可选择出战角色"),
        ("单人对战模块", "玩家选择神方与泰坦方，通过按钮操作攻击/技能/防御/逃跑，回合制文字战斗，AI 自动控制泰坦方"),
        ("战利品统计模块", "战斗结束后随机掉落 1-3 件道具，并奖励经验值与金币"),
        ("战绩查询模块", "弹窗显示所有战斗记录列表，统计奥林匹斯方与泰坦方的胜场及胜率"),
    ]
)

# ==================== 二、整体设计思路 ====================
add_heading("二、整体设计思路", level=1)

add_heading("2.1 界面布局规划", level=2)
add_para("主窗口采用 BorderLayout 布局，自上而下分为四个区域：", indent=False)
add_para("（1）顶部（NORTH）：标题栏，使用 FlowLayout 居中显示「奥林匹斯诸神征讨泰坦」金色大标题。", indent=False)
add_para("（2）中部（CENTER）：使用 JSplitPane 左右分栏。左侧为战斗日志文本域（JTextArea），占据约 520px 宽度，实时显示战斗过程文字信息；右侧为角色信息展示区，可滚动查看所有角色的属性与技能详情。", indent=False)
add_para("（3）底部（SOUTH）：使用 BoxLayout（Y_AXIS）纵向排列四行控制面板：第一行为角色选择行（下拉框+开始按钮），第二行为战斗状态行（双方 HP、回合数），第三行为操作按钮行（攻击/技能/防御/逃跑/战绩/清空），第四行为状态提示行。", indent=False)

add_heading("2.2 选用的 GUI 组件", level=2)
make_table(
    ["组件", "数量", "用途"],
    [
        ("JFrame", "1", "主窗口容器，承载所有 GUI 组件"),
        ("JTextArea", "2", "战斗日志区（左）+ 角色信息区（右）"),
        ("JComboBox", "2", "神方角色选择下拉框 + 泰坦方角色选择下拉框"),
        ("JButton", "7", "开始战斗/普通攻击/释放技能/防御回复/逃跑/战绩查询/清空日志"),
        ("JLabel", "4", "神方 HP 标签/泰坦 HP 标签/回合数标签/状态提示标签"),
        ("JScrollPane", "2", "战斗日志滚动面板 + 角色信息滚动面板"),
        ("JSplitPane", "1", "左右分栏分隔，可拖动调整两侧宽度"),
        ("JOptionPane", "按需", "战绩查询弹窗 + 错误提示对话框"),
        ("JPanel", "5", "顶部标题面板/选择面板/状态面板/操作面板/提示面板"),
        ("JSeparator", "1", "操作按钮区的垂直分隔线"),
    ]
)

add_heading("2.3 交互逻辑说明", level=2)
add_para("（1）角色选择：用户通过两个 JComboBox 下拉框分别选择神方和泰坦方角色，右侧信息区实时展示所有角色属性。选择角色后点击「开始战斗」按钮启动战斗。", indent=False)
add_para("（2）开始战斗：点击「开始战斗」按钮后，系统深拷贝选中角色（保护原始数据不被修改），初始化回合数为 1，启用战斗操作按钮，禁用选择控件和开始按钮，在日志区输出战斗开始信息及双方属性。", indent=False)
add_para("（3）回合制战斗：玩家点击「普通攻击/释放技能/防御回复」按钮后，执行对应行动并输出战斗日志，随后检查泰坦是否存活；若泰坦存活，则泰坦 AI 自动行动（50% 概率普通攻击、30% 概率技能攻击、20% 概率防御回复），再检查神方是否存活。每回合结束后更新双方 HP 和回合数显示。", indent=False)
add_para("（4）战斗结束：任一方 HP 归零或玩家选择逃跑时，战斗结束。系统禁用战斗操作按钮，恢复选择控件和开始按钮，生成战利品掉落，记录战斗战绩，并在日志区输出战斗结果。", indent=False)
add_para("（5）战绩查询：点击「战绩查询」按钮弹出对话框，显示所有历史战斗记录列表，以及奥林匹斯胜场、泰坦胜场、奥林匹斯胜率统计。", indent=False)
add_para("（6）清空日志：点击「清空日志」按钮清空战斗日志区域内容。", indent=False)

add_heading("2.4 配色方案设计", level=2)
add_para("为体现希腊神话的神秘庄严氛围，采用暗色调主题配色方案：", indent=False)
make_table(
    ["配色项", "色值", "说明"],
    [
        ("背景色 BG_COLOR", "RGB(30,30,45)", "深蓝紫色主背景，营造冥界神秘氛围"),
        ("面板色 PANEL_BG", "RGB(45,45,65)", "次级面板背景，区分视觉层次"),
        ("文字色 TEXT_COLOR", "RGB(220,215,200)", "暖白色文字，保证暗色背景下的可读性"),
        ("强调色 ACCENT_COLOR", "RGB(255,200,80)", "金色标题与边框，象征神界光辉"),
        ("攻击按钮", "RGB(200,80,80)", "红色，象征攻击与力量"),
        ("技能按钮", "RGB(100,150,255)", "蓝色，象征魔法与技能"),
        ("防御按钮", "RGB(80,180,130)", "绿色，象征回复与防御"),
        ("日志背景", "RGB(25,25,35)", "更深色背景，突出战斗文字"),
    ]
)

# ==================== 三、AI 使用记录 ====================
add_heading("三、AI 使用记录", level=1)

add_heading("3.1 使用的 AI 工具", level=2)
add_para("本次实验主要使用 TRAE IDE 内置 AI 助手作为辅助开发工具，涉及界面布局设计、组件代码生成、Bug 调试、代码优化等多个环节。", indent=False)

add_heading("3.2 AI 辅助的具体环节", level=2)
make_table(
    ["开发环节", "AI 辅助内容", "个人完成的调整与优化"],
    [
        ("创意构思", "AI 建议了暗色调主题配色方案、MUD 风格界面布局方向", "采纳配色方案思路，自行调整具体色值，确定 BorderLayout+JSplitPane 的整体布局结构"),
        ("界面布局", "AI 生成了 GUI 组件初始化与基础布局代码框架", "手动调整分隔位置、按钮尺寸、字体样式、边框美化，增加 TitledBorder 装饰"),
        ("组件代码", "AI 生成了 JComboBox、JButton、JTextArea 等组件的基础代码", "封装 createStyledButton、createStyledLabel 等方法统一管理组件样式，提高代码复用性"),
        ("事件监听", "AI 生成了 ActionListener 事件处理框架代码", "自行实现 startBattle、playerAction、endBattle 等完整战斗逻辑，确保回合制流程正确"),
        ("Bug 调试", "AI 协助定位 java.lang.Character 与自定义 Character 类命名冲突问题", "使用全限定名 com.olympus.entity.Character 解决命名冲突，在 ConsoleTest 中验证修复"),
        ("代码优化", "AI 建议使用深拷贝保护原始角色数据，避免重复战斗时血量异常", "采纳建议并实现 cloneCharacter 方法，在 startBattle 时深拷贝角色副本"),
    ]
)

add_heading("3.3 多轮修改与迭代过程", level=2)
add_para("第一轮：AI 生成了基础 JFrame 窗口和几个按钮，初始布局混乱，所有组件挤在一起，没有清晰的区域划分。个人调整：改用 BorderLayout + BoxLayout 组合布局方案，将窗口明确划分为顶部标题、中部内容、底部控制四个区域。", indent=False)
add_para("第二轮：AI 建议添加 JSplitPane 实现左右分栏布局，左侧放置战斗日志、右侧展示角色信息。个人调整：设置 dividerLocation 为 520px 确保日志区有足够宽度，并为左右两侧面板添加金色 TitledBorder 美化边框，提升视觉层次感。", indent=False)
add_para("第三轮：测试中发现战斗中直接修改了原始角色列表中的 HP 值，导致重复选择同一角色时血量不正确。个人调整：增加 cloneCharacter 深拷贝方法，在 startBattle 时对选中角色进行深拷贝，战斗操作只作用于副本，保护原始数据。", indent=False)
add_para("第四轮：AI 协助调试 ConsoleTest 时发现 java.lang.Character 与 com.olympus.entity.Character 命名冲突导致编译错误。个人调整：在 ConsoleTest 中使用全限定名引用自定义 Character 类，在 GUI 类中通过 import 明确指定包路径，确保编译通过。", indent=False)
add_para("第五轮：AI 建议为不同功能按钮设置不同颜色以区分功能类别（红色攻击/蓝色技能/绿色防御）。个人采纳建议并封装 createStyledButton 方法统一管理按钮样式，同时为所有按钮添加鼠标手型光标提示，提升用户体验。", indent=False)
add_para("第六轮：AI 建议使用 DefaultCaret 的 ALWAYS_UPDATE 策略使 JTextArea 自动滚动到最新内容。个人采纳并实现，解决了战斗日志过多时需要手动滚动查看的问题。", indent=False)

add_heading("3.4 个人在 AI 生成代码基础上的调整与优化", level=2)
add_para("（1）自行设计了完整的暗色主题配色方案（5 种核心颜色常量），营造希腊神话冥界战斗的神秘氛围，金色强调色呼应奥林匹斯神界主题。", indent=False)
add_para("（2）自行实现了完整的回合制战斗逻辑流程：玩家行动 → 检查敌方存活 → AI 回合 → 检查己方存活 → 回合数递增，确保战斗流程正确无误。", indent=False)
add_para("（3）自行设计了战利品系统：包含 8 种道具（奥利哈康矿石、神界精铁、泰坦之血、奥林匹斯圣水、冥河碎片、混沌水晶、永恒之火、命运丝线），每场战斗随机掉落 1-3 个，外加经验值和金币奖励。", indent=False)
add_para("（4）自行实现了战绩查询弹窗功能：统计总战斗场次、双方胜场数、奥林匹斯胜率，使用 JOptionPane 展示格式化的战绩列表。", indent=False)
add_para("（5）自行实现了角色深拷贝机制，保护原始角色数据不被战斗过程修改，确保每次新战斗都从满状态开始。", indent=False)
add_para("（6）自行封装了样式工具方法（createStyledButton、createStyledLabel、createTitledBorder 等），统一管理界面风格，提高代码可读性和可维护性。", indent=False)
add_para("（7）自行设计了底部控制面板的四行布局结构（角色选择行、状态行、操作按钮行、提示行），使用 BoxLayout 纵向排列，保证界面紧凑且功能分区清晰。", indent=False)

# ==================== 四、程序运行截图 ====================
add_heading("四、程序运行截图", level=1)

add_heading("4.1 主界面", level=2)
add_image_with_caption(
    "/workspace/screenshot_main.png",
    "图 4-1 程序主界面：顶部金色标题栏，左侧战斗日志区显示欢迎信息，右侧角色信息区展示 10 位角色属性，底部为角色选择下拉框和操作按钮"
)
add_para("主界面整体采用暗色调设计，顶部居中显示金色大标题「奥林匹斯诸神征讨泰坦」。左侧占主要区域的是战斗日志面板，程序启动时显示欢迎信息和操作提示。右侧为角色信息面板，分上下两部分展示奥林匹斯诸神和泰坦残部的详细属性（名称、称号、HP、攻击、防御、技能等）。底部控制面板包含角色选择下拉框、战斗状态显示、操作按钮组和状态提示文字。战斗开始前，攻击、技能、防御、逃跑按钮处于禁用状态。", indent=False)

add_heading("4.2 战斗中界面", level=2)
add_image_with_caption(
    "/workspace/screenshot_battle.png",
    "图 4-2 战斗进行中界面：日志区实时显示每回合战斗信息，状态栏显示双方 HP 和回合数，操作按钮可点击"
)
add_para("战斗进行中界面的核心变化：战斗日志区实时输出每回合的战斗详情，包括双方行动类型、造成伤害、剩余 HP 等信息，文字自动滚动到最新行。底部状态栏显示双方当前 HP 和当前回合数。所有战斗操作按钮（普通攻击、释放技能、防御回复、逃跑）变为可用状态，而角色选择下拉框和开始战斗按钮被禁用，防止战斗中误操作。玩家可以选择四种行动：普通攻击（稳定伤害）、释放技能（高伤害）、防御回复（恢复生命）、逃跑（直接认输结束战斗）。", indent=False)

add_heading("4.3 战斗结束界面", level=2)
add_image_with_caption(
    "/workspace/screenshot_end.png",
    "图 4-3 战斗结束界面：日志区显示战斗结果、战利品掉落和战绩记录，战斗按钮禁用，可选择新角色开始新战斗"
)
add_para("战斗结束后，日志区显示战斗结果总结、战利品掉落详情（道具、经验值、金币）、以及战绩记录信息。战斗操作按钮恢复禁用状态，角色选择下拉框和开始战斗按钮重新启用，玩家可以选择新的角色组合开始下一场战斗。状态栏显示最终双方 HP 和总回合数，状态提示文字更新为战斗结果。每次战斗结束后，战斗记录会自动添加到战绩列表中，可通过战绩查询按钮查看历史数据。", indent=False)

add_heading("4.4 战绩查询弹窗", level=2)
add_image_with_caption(
    "/workspace/screenshot_records.png",
    "图 4-4 战绩查询弹窗：显示所有历史战斗记录列表和胜率统计"
)
add_para("点击「战绩查询」按钮后弹出战绩对话框，列表形式展示所有历史战斗记录，每条记录包含战斗时间、神方角色、泰坦方角色、胜者、总回合数。底部统计总战斗场次、奥林匹斯胜场数、泰坦胜场数，以及奥林匹斯方的胜率百分比。战绩数据在程序运行期间保存在内存中，关闭程序后数据清空。该功能使用 JOptionPane 实现，通过 JTextArea 和 JScrollPane 展示可滚动的战绩列表。", indent=False)

doc.save(OUTPUT)
print(f"实验报告已成功生成: {OUTPUT}")
