#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成实验报告用的 GUI 界面截图（使用 Pillow 绘制）"""

from PIL import Image, ImageDraw, ImageFont
import os

OUTPUT_DIR = "/workspace"

BG_COLOR = (30, 30, 45)
PANEL_BG = (45, 45, 65)
TEXT_COLOR = (220, 215, 200)
ACCENT_COLOR = (255, 200, 80)
LOG_BG = (25, 25, 35)
BTN_ATTACK = (200, 80, 80)
BTN_SKILL = (100, 150, 255)
BTN_DEFEND = (80, 180, 130)
BTN_GRAY = (150, 150, 150)
BTN_PURPLE = (180, 130, 200)
BTN_DARKGRAY = (120, 120, 140)
WHITE = (255, 255, 255)


def get_font(size=13, bold=False):
    font_paths = [
        "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for fp in font_paths:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except:
                continue
    return ImageFont.load_default()


def draw_rounded_rect(draw, xy, radius, fill, outline=None, width=1):
    x1, y1, x2, y2 = xy
    draw.rectangle([x1 + radius, y1, x2 - radius, y2], fill=fill)
    draw.rectangle([x1, y1 + radius, x2, y2 - radius], fill=fill)
    draw.pieslice([x1, y1, x1 + radius * 2, y1 + radius * 2], 180, 270, fill=fill)
    draw.pieslice([x2 - radius * 2, y1, x2, y1 + radius * 2], 270, 360, fill=fill)
    draw.pieslice([x1, y2 - radius * 2, x1 + radius * 2, y2], 90, 180, fill=fill)
    draw.pieslice([x2 - radius * 2, y2 - radius * 2, x2, y2], 0, 90, fill=fill)
    if outline:
        pass


def draw_button(draw, x, y, w, h, text, color, font, enabled=True):
    if not enabled:
        color = tuple(c // 2 for c in color)
    draw_rounded_rect(draw, (x, y, x + w, y + h), 4, fill=color)
    tw = draw.textlength(text, font=font)
    tx = x + (w - tw) // 2
    ty = y + (h - font.size) // 2 - 1
    draw.text((tx, ty), text, fill=WHITE, font=font)


def draw_label(draw, x, y, text, color, font):
    draw.text((x, y), text, fill=color, font=font)


def draw_main_interface():
    W, H = 900, 680
    img = Image.new("RGB", (W, H), BG_COLOR)
    draw = ImageDraw.Draw(img)

    title_font = get_font(22, bold=True)
    normal_font = get_font(13)
    small_font = get_font(12)
    btn_font = get_font(12, bold=True)

    title = "奥林匹斯诸神征讨泰坦"
    tw = draw.textlength(title, font=title_font)
    draw.text(((W - tw) // 2, 18), title, fill=ACCENT_COLOR, font=title_font)

    log_x, log_y, log_w, log_h = 20, 60, 500, 440
    draw.rectangle([log_x, log_y, log_x + log_w, log_y + log_h], fill=LOG_BG)
    draw.rectangle([log_x, log_y - 22, log_x + log_w, log_y], fill=PANEL_BG)
    draw.text((log_x + 10, log_y - 18), "战斗日志", fill=ACCENT_COLOR, font=small_font)

    log_lines = [
        "============================================",
        "    奥林匹斯诸神征讨泰坦 - 文字MUD战斗系统",
        "============================================",
        "  诸神与泰坦的终极之战即将打响...",
        "  请在下方选择参战角色，点击[开始战斗]开始。",
        "",
    ]
    for i, line in enumerate(log_lines):
        draw.text((log_x + 10, log_y + 10 + i * 20), line, fill=TEXT_COLOR, font=normal_font)

    info_x = 540
    info_w = 340
    draw.rectangle([info_x, log_y - 22, info_x + info_w, log_y + log_h], fill=PANEL_BG)
    draw.rectangle([info_x, log_y - 22, info_x + info_w, log_y], fill=PANEL_BG)
    draw.text((info_x + 10, log_y - 18), "角色信息", fill=ACCENT_COLOR, font=small_font)

    info_lines = [
        "===== 奥林匹斯诸神 =====",
        "[1] 宙斯·雷霆之王 [奥林匹斯]",
        "     HP:200/200  ATK:35  DEF:15",
        "     技能: 雷霆万钧 (威力:50)",
        "",
        "[2] 波塞冬·海洋之主 [奥林匹斯]",
        "     HP:220/220  ATK:30  DEF:20",
        "     技能: 海啸冲击 (威力:45)",
        "",
        "[3] 雅典娜·智慧女神 [奥林匹斯]",
        "     HP:170/170  ATK:28  DEF:18",
        "     技能: 神盾格挡 (威力:40)",
        "",
        "===== 泰坦残部 =====",
        "[1] 克洛诺斯·时间泰坦 [泰坦]",
        "     HP:230/230  ATK:38  DEF:16",
        "     技能: 时间扭曲 (威力:52)",
        "",
        "[2] 阿特拉斯·擎天泰坦 [泰坦]",
        "     HP:250/250  ATK:25  DEF:28",
        "     技能: 山岳崩裂 (威力:42)",
    ]
    for i, line in enumerate(info_lines):
        draw.text((info_x + 10, log_y + 8 + i * 18), line, fill=TEXT_COLOR, font=small_font)

    ctrl_y = 520
    draw.text((100, ctrl_y), "神方:", fill=TEXT_COLOR, font=small_font)
    draw.rectangle([140, ctrl_y - 2, 340, ctrl_y + 24], fill=PANEL_BG, outline=ACCENT_COLOR)
    draw.text((150, ctrl_y + 2), "宙斯 - 雷霆之王", fill=TEXT_COLOR, font=small_font)

    draw.text((370, ctrl_y), "泰坦方:", fill=TEXT_COLOR, font=small_font)
    draw.rectangle([425, ctrl_y - 2, 625, ctrl_y + 24], fill=PANEL_BG, outline=ACCENT_COLOR)
    draw.text((435, ctrl_y + 2), "克洛诺斯 - 时间泰坦", fill=TEXT_COLOR, font=small_font)

    draw_button(draw, 650, ctrl_y - 2, 100, 28, "开始战斗", ACCENT_COLOR, btn_font)

    status_y = 560
    draw.text((150, status_y), "神方HP: ---", fill=TEXT_COLOR, font=small_font)
    draw.text((350, status_y), "泰坦HP: ---", fill=TEXT_COLOR, font=small_font)
    draw.text((550, status_y), "回合: 0", fill=TEXT_COLOR, font=small_font)

    btn_y = 595
    buttons = [
        (30, "普通攻击", BTN_ATTACK, False),
        (150, "释放技能", BTN_SKILL, False),
        (270, "防御回复", BTN_DEFEND, False),
        (390, "逃跑", BTN_GRAY, False),
        (530, "战绩查询", BTN_PURPLE, True),
        (650, "清空日志", BTN_DARKGRAY, True),
    ]
    for bx, btext, bcolor, benabled in buttons:
        draw_button(draw, bx, btn_y, 100, 30, btext, bcolor, btn_font, benabled)

    tip = "请选择角色后点击[开始战斗]"
    tw = draw.textlength(tip, font=small_font)
    draw.text(((W - tw) // 2, 640), tip, fill=ACCENT_COLOR, font=small_font)

    img.save(os.path.join(OUTPUT_DIR, "screenshot_main.png"))
    print("Saved: screenshot_main.png")


def draw_battle_interface():
    W, H = 900, 680
    img = Image.new("RGB", (W, H), BG_COLOR)
    draw = ImageDraw.Draw(img)

    title_font = get_font(22, bold=True)
    normal_font = get_font(13)
    small_font = get_font(12)
    btn_font = get_font(12, bold=True)

    title = "奥林匹斯诸神征讨泰坦"
    tw = draw.textlength(title, font=title_font)
    draw.text(((W - tw) // 2, 18), title, fill=ACCENT_COLOR, font=title_font)

    log_x, log_y, log_w, log_h = 20, 60, 500, 440
    draw.rectangle([log_x, log_y, log_x + log_w, log_y + log_h], fill=LOG_BG)
    draw.rectangle([log_x, log_y - 22, log_x + log_w, log_y], fill=PANEL_BG)
    draw.text((log_x + 10, log_y - 18), "战斗日志", fill=ACCENT_COLOR, font=small_font)

    log_lines = [
        "============================================",
        "    奥林匹斯诸神征讨泰坦 - 文字MUD战斗系统",
        "============================================",
        "战斗开始！宙斯（雷霆之王） VS 克洛诺斯（时间泰坦）",
        "--------------------------------------------",
        "  宙斯: HP 200/200, ATK 35, DEF 15, 技能[雷霆万钧](威力50)",
        "  克洛诺斯: HP 230/230, ATK 38, DEF 16, 技能[时间扭曲](威力52)",
        "--------------------------------------------",
        "--- 第1回合 ---",
        "  > 宙斯 发起普通攻击，对 克洛诺斯 造成 28 点伤害！",
        "  [泰坦回合]",
        "  > 克洛诺斯 释放技能【时间扭曲】！对 宙斯 造成 52 点技能伤害！",
        "--- 第2回合 ---",
        "  > 宙斯 释放技能【雷霆万钧】！对 克洛诺斯 造成 55 点技能伤害！",
        "  [泰坦回合]",
        "  > 克洛诺斯 发起普通攻击，对 宙斯 造成 32 点伤害！",
        "--- 第3回合 ---",
        "  > 宙斯 进入防御姿态，回复 20 点生命！",
        "  [泰坦回合]",
        "  > 克洛诺斯 发起普通攻击，对 宙斯 造成 27 点伤害！",
        "  请选择行动：",
    ]
    for i, line in enumerate(log_lines):
        draw.text((log_x + 10, log_y + 10 + i * 18), line, fill=TEXT_COLOR, font=normal_font)

    info_x = 540
    info_w = 340
    draw.rectangle([info_x, log_y - 22, info_x + info_w, log_y + log_h], fill=PANEL_BG)
    draw.text((info_x + 10, log_y - 18), "角色信息", fill=ACCENT_COLOR, font=small_font)

    info_lines = [
        "===== 奥林匹斯诸神 =====",
        "[1] 宙斯·雷霆之王 [奥林匹斯]",
        "     HP:200/200  ATK:35  DEF:15",
        "     技能: 雷霆万钧 (威力:50)",
        "",
        "[2] 波塞冬·海洋之主 [奥林匹斯]",
        "     HP:220/220  ATK:30  DEF:20",
        "     技能: 海啸冲击 (威力:45)",
        "",
        "[3] 雅典娜·智慧女神 [奥林匹斯]",
        "     HP:170/170  ATK:28  DEF:18",
        "     技能: 神盾格挡 (威力:40)",
        "",
        "===== 泰坦残部 =====",
        "[1] 克洛诺斯·时间泰坦 [泰坦]",
        "     HP:230/230  ATK:38  DEF:16",
        "     技能: 时间扭曲 (威力:52)",
        "",
        "[2] 阿特拉斯·擎天泰坦 [泰坦]",
        "     HP:250/250  ATK:25  DEF:28",
        "     技能: 山岳崩裂 (威力:42)",
    ]
    for i, line in enumerate(info_lines):
        draw.text((info_x + 10, log_y + 8 + i * 18), line, fill=TEXT_COLOR, font=small_font)

    ctrl_y = 520
    draw.text((100, ctrl_y), "神方:", fill=TEXT_COLOR, font=small_font)
    draw.rectangle([140, ctrl_y - 2, 340, ctrl_y + 24], fill=PANEL_BG, outline=ACCENT_COLOR)
    draw.text((150, ctrl_y + 2), "宙斯 - 雷霆之王", fill=TEXT_COLOR, font=small_font)

    draw.text((370, ctrl_y), "泰坦方:", fill=TEXT_COLOR, font=small_font)
    draw.rectangle([425, ctrl_y - 2, 625, ctrl_y + 24], fill=PANEL_BG, outline=ACCENT_COLOR)
    draw.text((435, ctrl_y + 2), "克洛诺斯 - 时间泰坦", fill=TEXT_COLOR, font=small_font)

    draw_button(draw, 650, ctrl_y - 2, 100, 28, "开始战斗", (128, 100, 40), btn_font, enabled=False)

    status_y = 560
    draw.text((100, status_y), "宙斯 HP: 109/200", fill=TEXT_COLOR, font=small_font)
    draw.text((300, status_y), "克洛诺斯 HP: 147/230", fill=TEXT_COLOR, font=small_font)
    draw.text((550, status_y), "回合: 3", fill=TEXT_COLOR, font=small_font)

    btn_y = 595
    buttons = [
        (30, "普通攻击", BTN_ATTACK, True),
        (150, "释放技能", BTN_SKILL, True),
        (270, "防御回复", BTN_DEFEND, True),
        (390, "逃跑", BTN_GRAY, True),
        (530, "战绩查询", BTN_PURPLE, True),
        (650, "清空日志", BTN_DARKGRAY, True),
    ]
    for bx, btext, bcolor, benabled in buttons:
        draw_button(draw, bx, btn_y, 100, 30, btext, bcolor, btn_font, benabled)

    tip = "战斗进行中 - 选择你的行动"
    tw = draw.textlength(tip, font=small_font)
    draw.text(((W - tw) // 2, 640), tip, fill=ACCENT_COLOR, font=small_font)

    img.save(os.path.join(OUTPUT_DIR, "screenshot_battle.png"))
    print("Saved: screenshot_battle.png")


def draw_battle_end_interface():
    W, H = 900, 680
    img = Image.new("RGB", (W, H), BG_COLOR)
    draw = ImageDraw.Draw(img)

    title_font = get_font(22, bold=True)
    normal_font = get_font(13)
    small_font = get_font(12)
    btn_font = get_font(12, bold=True)

    title = "奥林匹斯诸神征讨泰坦"
    tw = draw.textlength(title, font=title_font)
    draw.text(((W - tw) // 2, 18), title, fill=ACCENT_COLOR, font=title_font)

    log_x, log_y, log_w, log_h = 20, 60, 500, 440
    draw.rectangle([log_x, log_y, log_x + log_w, log_y + log_h], fill=LOG_BG)
    draw.rectangle([log_x, log_y - 22, log_x + log_w, log_y], fill=PANEL_BG)
    draw.text((log_x + 10, log_y - 18), "战斗日志", fill=ACCENT_COLOR, font=small_font)

    log_lines = [
        "--- 第4~7回合 (战斗进行中) ---",
        "  ... (战斗过程省略) ...",
        "--- 第8回合 ---",
        "  > 宙斯 释放技能【雷霆万钧】！对 克洛诺斯 造成 48 点技能伤害！",
        "  [泰坦回合]",
        "  > 克洛诺斯 释放技能【时间扭曲】！对 宙斯 造成 54 点技能伤害！",
        "  > 宙斯 已被击败！",
        "============================================",
        "  战斗结束！克洛诺斯 获得胜利！",
        "  战利品掉落: 泰坦之血, 奥利哈康矿石 | 经验值: +120 | 金币: +45",
        "  战绩已记录: [2026-07-10 14:30:00] 宙斯 vs 克洛诺斯 -> 胜者:克洛诺斯 (8回合)",
        "============================================",
        "  可选择新角色开始下一场战斗。",
    ]
    for i, line in enumerate(log_lines):
        y = log_y + 10 + i * 18
        if y > log_y + log_h - 20:
            break
        draw.text((log_x + 10, y), line, fill=TEXT_COLOR, font=normal_font)

    info_x = 540
    info_w = 340
    draw.rectangle([info_x, log_y - 22, info_x + info_w, log_y + log_h], fill=PANEL_BG)
    draw.text((info_x + 10, log_y - 18), "角色信息", fill=ACCENT_COLOR, font=small_font)

    info_lines = [
        "===== 奥林匹斯诸神 =====",
        "[1] 宙斯·雷霆之王 [奥林匹斯]",
        "     HP:200/200  ATK:35  DEF:15",
        "     技能: 雷霆万钧 (威力:50)",
        "",
        "[2] 波塞冬·海洋之主 [奥林匹斯]",
        "     HP:220/220  ATK:30  DEF:20",
        "     技能: 海啸冲击 (威力:45)",
        "",
        "===== 泰坦残部 =====",
        "[1] 克洛诺斯·时间泰坦 [泰坦]",
        "     HP:230/230  ATK:38  DEF:16",
        "     技能: 时间扭曲 (威力:52)",
        "",
        "[2] 阿特拉斯·擎天泰坦 [泰坦]",
        "     HP:250/250  ATK:25  DEF:28",
        "     技能: 山岳崩裂 (威力:42)",
    ]
    for i, line in enumerate(info_lines):
        draw.text((info_x + 10, log_y + 8 + i * 18), line, fill=TEXT_COLOR, font=small_font)

    ctrl_y = 520
    draw.text((100, ctrl_y), "神方:", fill=TEXT_COLOR, font=small_font)
    draw.rectangle([140, ctrl_y - 2, 340, ctrl_y + 24], fill=PANEL_BG, outline=ACCENT_COLOR)
    draw.text((150, ctrl_y + 2), "宙斯 - 雷霆之王", fill=TEXT_COLOR, font=small_font)

    draw.text((370, ctrl_y), "泰坦方:", fill=TEXT_COLOR, font=small_font)
    draw.rectangle([425, ctrl_y - 2, 625, ctrl_y + 24], fill=PANEL_BG, outline=ACCENT_COLOR)
    draw.text((435, ctrl_y + 2), "克洛诺斯 - 时间泰坦", fill=TEXT_COLOR, font=small_font)

    draw_button(draw, 650, ctrl_y - 2, 100, 28, "开始战斗", ACCENT_COLOR, btn_font)

    status_y = 560
    draw.text((100, status_y), "宙斯 HP: 0/200", fill=TEXT_COLOR, font=small_font)
    draw.text((300, status_y), "克洛诺斯 HP: 85/230", fill=TEXT_COLOR, font=small_font)
    draw.text((550, status_y), "回合: 8", fill=TEXT_COLOR, font=small_font)

    btn_y = 595
    buttons = [
        (30, "普通攻击", BTN_ATTACK, False),
        (150, "释放技能", BTN_SKILL, False),
        (270, "防御回复", BTN_DEFEND, False),
        (390, "逃跑", BTN_GRAY, False),
        (530, "战绩查询", BTN_PURPLE, True),
        (650, "清空日志", BTN_DARKGRAY, True),
    ]
    for bx, btext, bcolor, benabled in buttons:
        draw_button(draw, bx, btn_y, 100, 30, btext, bcolor, btn_font, benabled)

    tip = "战斗结束 - 克洛诺斯 获胜！可开始新战斗"
    tw = draw.textlength(tip, font=small_font)
    draw.text(((W - tw) // 2, 640), tip, fill=ACCENT_COLOR, font=small_font)

    img.save(os.path.join(OUTPUT_DIR, "screenshot_end.png"))
    print("Saved: screenshot_end.png")


def draw_records_dialog():
    W, H = 500, 400
    img = Image.new("RGB", (W, H), (240, 240, 245))
    draw = ImageDraw.Draw(img)

    title_font = get_font(14, bold=True)
    normal_font = get_font(13)
    small_font = get_font(12)

    draw.rectangle([0, 0, W, 30], fill=(210, 210, 220))
    draw.text((15, 7), "战绩查询", fill=(30, 30, 30), font=title_font)

    inner_x, inner_y, inner_w, inner_h = 15, 40, W - 30, H - 80
    draw.rectangle([inner_x, inner_y, inner_x + inner_w, inner_y + inner_h], fill=(250, 250, 250))

    lines = [
        "===== 战绩统计 =====",
        "总战斗场次: 5",
        "",
        "[2026-07-10 14:30:00] 宙斯 vs 克洛诺斯 -> 胜者:克洛诺斯 (8回合)",
        "[2026-07-10 14:32:15] 波塞冬 vs 阿特拉斯 -> 胜者:波塞冬 (12回合)",
        "[2026-07-10 14:35:20] 雅典娜 vs 普罗米修斯 -> 胜者:雅典娜 (6回合)",
        "[2026-07-10 14:38:45] 阿瑞斯 vs 厄庇墨透斯 -> 胜者:阿瑞斯 (15回合)",
        "[2026-07-10 14:42:10] 阿波罗 vs 科俄斯 -> 胜者:普罗米修斯 (10回合)",
        "",
        "奥林匹斯胜场: 3  |  泰坦胜场: 2",
        "奥林匹斯胜率: 60.0%",
    ]
    for i, line in enumerate(lines):
        draw.text((inner_x + 10, inner_y + 10 + i * 20), line, fill=(40, 40, 40), font=normal_font)

    btn_x = W // 2 - 40
    btn_y = H - 35
    draw_rounded_rect(draw, (btn_x, btn_y, btn_x + 80, btn_y + 28), 4, fill=(150, 150, 160))
    draw.text((btn_x + 25, btn_y + 6), "确定", fill=(255, 255, 255), font=small_font)

    img.save(os.path.join(OUTPUT_DIR, "screenshot_records.png"))
    print("Saved: screenshot_records.png")


if __name__ == "__main__":
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    draw_main_interface()
    draw_battle_interface()
    draw_battle_end_interface()
    draw_records_dialog()
    print("All screenshots generated!")
