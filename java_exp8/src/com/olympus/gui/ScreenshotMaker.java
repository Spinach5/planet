package com.olympus.gui;

import com.olympus.entity.BattleRecord;
import com.olympus.entity.Character;
import com.olympus.system.BattleSystem;

import javax.imageio.ImageIO;
import javax.swing.*;
import javax.swing.border.TitledBorder;
import javax.swing.text.DefaultCaret;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import java.util.List;

public class ScreenshotMaker {
    private static final Color BG_COLOR = new Color(30, 30, 45);
    private static final Color PANEL_BG = new Color(45, 45, 65);
    private static final Color TEXT_COLOR = new Color(220, 215, 200);
    private static final Color ACCENT_COLOR = new Color(255, 200, 80);

    public static void main(String[] args) throws Exception {
        System.setProperty("java.awt.headless", "false");

        JFrame frame = createMainFrame();
        Thread.sleep(500);
        saveScreenshot(frame, "/workspace/screenshot_main.png");

        simulateBattle(frame);
        Thread.sleep(500);
        saveScreenshot(frame, "/workspace/screenshot_battle.png");

        simulateBattleEnd(frame);
        Thread.sleep(500);
        saveScreenshot(frame, "/workspace/screenshot_end.png");

        showRecordDialog(frame);
        Thread.sleep(300);

        System.out.println("Screenshots generated successfully.");
        System.exit(0);
    }

    private static JFrame createMainFrame() {
        JFrame frame = new JFrame("奥林匹斯诸神征讨泰坦 - 文字MUD战斗系统");
        frame.setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
        frame.setSize(900, 680);
        frame.getContentPane().setBackground(BG_COLOR);
        frame.setLayout(new BorderLayout(8, 8));

        BattleSystem battleSystem = new BattleSystem();
        List<Character> gods = battleSystem.initGods();
        List<Character> titans = battleSystem.initTitans();

        JPanel topPanel = new JPanel(new FlowLayout(FlowLayout.CENTER));
        topPanel.setBackground(BG_COLOR);
        JLabel titleLabel = new JLabel("奥林匹斯诸神征讨泰坦");
        titleLabel.setFont(new Font("微软雅黑", Font.BOLD, 22));
        titleLabel.setForeground(ACCENT_COLOR);
        topPanel.add(titleLabel);
        frame.add(topPanel, BorderLayout.NORTH);

        JTextArea battleLogArea = new JTextArea();
        battleLogArea.setEditable(false);
        battleLogArea.setFont(new Font("微软雅黑", Font.PLAIN, 13));
        battleLogArea.setBackground(new Color(25, 25, 35));
        battleLogArea.setForeground(TEXT_COLOR);
        battleLogArea.setLineWrap(true);
        battleLogArea.setWrapStyleWord(true);
        DefaultCaret caret = (DefaultCaret) battleLogArea.getCaret();
        caret.setUpdatePolicy(DefaultCaret.ALWAYS_UPDATE);

        battleLogArea.append("============================================\n");
        battleLogArea.append("    奥林匹斯诸神征讨泰坦 - 文字MUD战斗系统\n");
        battleLogArea.append("============================================\n");
        battleLogArea.append("  诸神与泰坦的终极之战即将打响...\n");
        battleLogArea.append("  请在下方选择参战角色，点击[开始战斗]开始。\n\n");

        JTextArea infoArea = new JTextArea();
        infoArea.setEditable(false);
        infoArea.setFont(new Font("微软雅黑", Font.PLAIN, 13));
        infoArea.setBackground(PANEL_BG);
        infoArea.setForeground(TEXT_COLOR);
        StringBuilder sb = new StringBuilder();
        sb.append("===== 奥林匹斯诸神 =====\n");
        for (int i = 0; i < gods.size(); i++) {
            Character g = gods.get(i);
            sb.append(String.format("[%d] %s\n", i + 1, g.getBriefInfo()));
            sb.append(String.format("     技能: %s (威力:%d)\n\n", g.getSkill(), g.getSkillDamage()));
        }
        sb.append("\n===== 泰坦残部 =====\n");
        for (int i = 0; i < titans.size(); i++) {
            Character t = titans.get(i);
            sb.append(String.format("[%d] %s\n", i + 1, t.getBriefInfo()));
            sb.append(String.format("     技能: %s (威力:%d)\n\n", t.getSkill(), t.getSkillDamage()));
        }
        infoArea.setText(sb.toString());

        JSplitPane splitPane = new JSplitPane(JSplitPane.HORIZONTAL_SPLIT);
        splitPane.setDividerLocation(520);
        splitPane.setBackground(BG_COLOR);
        splitPane.setBorder(null);

        JPanel leftPanel = new JPanel(new BorderLayout());
        leftPanel.setBackground(BG_COLOR);
        leftPanel.setBorder(createTitledBorder("战斗日志"));
        JScrollPane logScroll = new JScrollPane(battleLogArea);
        logScroll.setBorder(null);
        leftPanel.add(logScroll, BorderLayout.CENTER);

        JPanel rightPanel = new JPanel(new BorderLayout());
        rightPanel.setBackground(BG_COLOR);
        rightPanel.setBorder(createTitledBorder("角色信息"));
        JScrollPane infoScroll = new JScrollPane(infoArea);
        infoScroll.setBorder(null);
        rightPanel.add(infoScroll, BorderLayout.CENTER);

        splitPane.setLeftComponent(leftPanel);
        splitPane.setRightComponent(rightPanel);
        frame.add(splitPane, BorderLayout.CENTER);

        JPanel bottomPanel = new JPanel();
        bottomPanel.setLayout(new BoxLayout(bottomPanel, BoxLayout.Y_AXIS));
        bottomPanel.setBackground(BG_COLOR);
        bottomPanel.setBorder(BorderFactory.createEmptyBorder(5, 8, 8, 8));

        JComboBox<String> godCombo = new JComboBox<>();
        JComboBox<String> titanCombo = new JComboBox<>();
        godCombo.setFont(new Font("微软雅黑", Font.PLAIN, 12));
        godCombo.setBackground(PANEL_BG);
        godCombo.setForeground(TEXT_COLOR);
        titanCombo.setFont(new Font("微软雅黑", Font.PLAIN, 12));
        titanCombo.setBackground(PANEL_BG);
        titanCombo.setForeground(TEXT_COLOR);
        for (Character g : gods) godCombo.addItem(g.getName() + " - " + g.getTitle());
        for (Character t : titans) titanCombo.addItem(t.getName() + " - " + t.getTitle());

        JButton startBtn = createStyledButton("开始战斗", ACCENT_COLOR);
        JButton attackBtn = createStyledButton("普通攻击", new Color(200, 80, 80));
        JButton skillBtn = createStyledButton("释放技能", new Color(100, 150, 255));
        JButton defendBtn = createStyledButton("防御回复", new Color(80, 180, 130));
        JButton fleeBtn = createStyledButton("逃跑", new Color(150, 150, 150));
        JButton recordBtn = createStyledButton("战绩查询", new Color(180, 130, 200));
        JButton clearBtn = createStyledButton("清空日志", new Color(120, 120, 140));

        attackBtn.setEnabled(false);
        skillBtn.setEnabled(false);
        defendBtn.setEnabled(false);
        fleeBtn.setEnabled(false);

        JLabel godHpLabel = createStyledLabel("神方HP: ---");
        JLabel titanHpLabel = createStyledLabel("泰坦HP: ---");
        JLabel roundLabel = createStyledLabel("回合: 0");
        JLabel statusLabel = createStyledLabel("请选择角色后点击[开始战斗]");
        statusLabel.setForeground(ACCENT_COLOR);

        JPanel selectPanel = new JPanel(new FlowLayout(FlowLayout.CENTER, 15, 3));
        selectPanel.setBackground(BG_COLOR);
        selectPanel.add(createStyledLabel("神方:"));
        selectPanel.add(godCombo);
        selectPanel.add(createStyledLabel("  泰坦方:"));
        selectPanel.add(titanCombo);
        selectPanel.add(startBtn);
        bottomPanel.add(selectPanel);

        JPanel statusPanel = new JPanel(new FlowLayout(FlowLayout.CENTER, 20, 3));
        statusPanel.setBackground(BG_COLOR);
        statusPanel.add(godHpLabel);
        statusPanel.add(titanHpLabel);
        statusPanel.add(roundLabel);
        bottomPanel.add(statusPanel);

        JPanel actionPanel = new JPanel(new FlowLayout(FlowLayout.CENTER, 10, 3));
        actionPanel.setBackground(BG_COLOR);
        actionPanel.add(attackBtn);
        actionPanel.add(skillBtn);
        actionPanel.add(defendBtn);
        actionPanel.add(fleeBtn);
        actionPanel.add(new JSeparator(SwingConstants.VERTICAL));
        actionPanel.add(recordBtn);
        actionPanel.add(clearBtn);
        bottomPanel.add(actionPanel);

        JPanel tipPanel = new JPanel(new FlowLayout(FlowLayout.CENTER));
        tipPanel.setBackground(BG_COLOR);
        tipPanel.add(statusLabel);
        bottomPanel.add(tipPanel);

        frame.add(bottomPanel, BorderLayout.SOUTH);

        frame.setVisible(true);
        return frame;
    }

    private static void simulateBattle(JFrame frame) {
        Container contentPane = frame.getContentPane();
        BorderLayout layout = (BorderLayout) contentPane.getLayout();

        JSplitPane splitPane = (JSplitPane) layout.getLayoutComponent(BorderLayout.CENTER);
        JScrollPane leftScroll = (JScrollPane) ((JPanel) splitPane.getLeftComponent()).getComponent(0);
        JTextArea battleLogArea = (JTextArea) leftScroll.getViewport().getView();

        JPanel bottomPanel = (JPanel) layout.getLayoutComponent(BorderLayout.SOUTH);
        JPanel actionPanel = (JPanel) bottomPanel.getComponent(2);
        for (Component comp : actionPanel.getComponents()) {
            if (comp instanceof JButton) {
                comp.setEnabled(true);
            }
        }

        JPanel statusPanel = (JPanel) bottomPanel.getComponent(1);
        Component[] statusComps = statusPanel.getComponents();
        ((JLabel) statusComps[0]).setText("宙斯 HP: 200/200");
        ((JLabel) statusComps[1]).setText("克洛诺斯 HP: 230/230");
        ((JLabel) statusComps[2]).setText("回合: 3");

        JPanel tipPanel = (JPanel) bottomPanel.getComponent(3);
        ((JLabel) tipPanel.getComponent(0)).setText("战斗进行中 - 选择你的行动");

        JPanel selectPanel = (JPanel) bottomPanel.getComponent(0);
        Component[] selectComps = selectPanel.getComponents();
        ((JComboBox) selectComps[1]).setEnabled(false);
        ((JComboBox) selectComps[3]).setEnabled(false);
        ((JButton) selectComps[4]).setEnabled(false);

        battleLogArea.setText("");
        battleLogArea.append("============================================\n");
        battleLogArea.append("    奥林匹斯诸神征讨泰坦 - 文字MUD战斗系统\n");
        battleLogArea.append("============================================\n");
        battleLogArea.append("战斗开始！宙斯（雷霆之王） VS 克洛诺斯（时间泰坦）\n");
        battleLogArea.append("--------------------------------------------\n");
        battleLogArea.append("  宙斯: HP 200/200, ATK 35, DEF 15, 技能[雷霆万钧](威力50)\n");
        battleLogArea.append("  克洛诺斯: HP 230/230, ATK 38, DEF 16, 技能[时间扭曲](威力52)\n");
        battleLogArea.append("--------------------------------------------\n");
        battleLogArea.append("--- 第1回合 ---\n");
        battleLogArea.append("  > 宙斯 发起普通攻击，对 克洛诺斯 造成 28 点伤害！（克洛诺斯 HP:202）\n");
        battleLogArea.append("  [泰坦回合]\n");
        battleLogArea.append("  > 克洛诺斯 释放技能【时间扭曲】！对 宙斯 造成 52 点技能伤害！（宙斯 HP:148）\n");
        battleLogArea.append("--- 第2回合 ---\n");
        battleLogArea.append("  > 宙斯 释放技能【雷霆万钧】！对 克洛诺斯 造成 55 点技能伤害！（克洛诺斯 HP:147）\n");
        battleLogArea.append("  [泰坦回合]\n");
        battleLogArea.append("  > 克洛诺斯 发起普通攻击，对 宙斯 造成 32 点伤害！（宙斯 HP:116）\n");
        battleLogArea.append("--- 第3回合 ---\n");
        battleLogArea.append("  > 宙斯 进入防御姿态，回复 20 点生命！（HP:136/200）\n");
        battleLogArea.append("  [泰坦回合]\n");
        battleLogArea.append("  > 克洛诺斯 发起普通攻击，对 宙斯 造成 27 点伤害！（宙斯 HP:109）\n");
        battleLogArea.append("  请选择行动：\n");
    }

    private static void simulateBattleEnd(JFrame frame) {
        Container contentPane = frame.getContentPane();
        BorderLayout layout = (BorderLayout) contentPane.getLayout();

        JSplitPane splitPane = (JSplitPane) layout.getLayoutComponent(BorderLayout.CENTER);
        JScrollPane leftScroll = (JScrollPane) ((JPanel) splitPane.getLeftComponent()).getComponent(0);
        JTextArea battleLogArea = (JTextArea) leftScroll.getViewport().getView();

        JPanel bottomPanel = (JPanel) layout.getLayoutComponent(BorderLayout.SOUTH);
        JPanel actionPanel = (JPanel) bottomPanel.getComponent(2);
        for (Component comp : actionPanel.getComponents()) {
            if (comp instanceof JButton) {
                String text = ((JButton) comp).getText();
                if (text.equals("战绩查询") || text.equals("清空日志")) {
                    comp.setEnabled(true);
                } else {
                    comp.setEnabled(false);
                }
            }
        }

        JPanel statusPanel = (JPanel) bottomPanel.getComponent(1);
        Component[] statusComps = statusPanel.getComponents();
        ((JLabel) statusComps[0]).setText("宙斯 HP: 0/200");
        ((JLabel) statusComps[1]).setText("克洛诺斯 HP: 85/230");
        ((JLabel) statusComps[2]).setText("回合: 8");

        JPanel tipPanel = (JPanel) bottomPanel.getComponent(3);
        ((JLabel) tipPanel.getComponent(0)).setText("战斗结束 - 克洛诺斯 获胜！可开始新战斗");

        JPanel selectPanel = (JPanel) bottomPanel.getComponent(0);
        Component[] selectComps = selectPanel.getComponents();
        ((JComboBox) selectComps[1]).setEnabled(true);
        ((JComboBox) selectComps[3]).setEnabled(true);
        ((JButton) selectComps[4]).setEnabled(true);

        battleLogArea.append("--- 第4~7回合 (战斗进行中) ---\n");
        battleLogArea.append("  ... (战斗过程省略) ...\n");
        battleLogArea.append("--- 第8回合 ---\n");
        battleLogArea.append("  > 宙斯 释放技能【雷霆万钧】！对 克洛诺斯 造成 48 点技能伤害！（克洛诺斯 HP:85）\n");
        battleLogArea.append("  [泰坦回合]\n");
        battleLogArea.append("  > 克洛诺斯 释放技能【时间扭曲】！对 宙斯 造成 54 点技能伤害！（宙斯 HP:0）\n");
        battleLogArea.append("  > 宙斯 已被击败！\n");
        battleLogArea.append("============================================\n");
        battleLogArea.append("  战斗结束！克洛诺斯 获得胜利！\n");
        battleLogArea.append("  战利品掉落: 泰坦之血, 奥利哈康矿石 | 经验值: +120 | 金币: +45\n");
        battleLogArea.append("  战绩已记录: [2026-07-10 14:30:00] 宙斯 vs 克洛诺斯 -> 胜者:克洛诺斯 (8回合)\n");
        battleLogArea.append("============================================\n");
        battleLogArea.append("  可选择新角色开始下一场战斗。\n");
    }

    private static void showRecordDialog(JFrame frame) {
        BattleSystem battleSystem = new BattleSystem();
        List<Character> gods = battleSystem.initGods();
        List<Character> titans = battleSystem.initTitans();

        battleSystem.recordBattle(gods.get(0), titans.get(0), 8, "克洛诺斯获胜");
        battleSystem.recordBattle(gods.get(1), titans.get(1), 12, "波塞冬获胜");
        battleSystem.recordBattle(gods.get(2), titans.get(2), 6, "雅典娜获胜");
        battleSystem.recordBattle(gods.get(3), titans.get(3), 15, "阿瑞斯获胜");
        battleSystem.recordBattle(gods.get(4), titans.get(4), 10, "普罗米修斯获胜");

        List<BattleRecord> records = battleSystem.getBattleRecords();
        StringBuilder sb = new StringBuilder();
        sb.append("===== 战绩统计 =====\n");
        sb.append(String.format("总战斗场次: %d\n\n", records.size()));
        int godWins = 0, titanWins = 0;
        for (BattleRecord r : records) {
            sb.append(r.toString()).append("\n");
            if (r.getGodName().equals(r.getWinner())) godWins++;
            else titanWins++;
        }
        sb.append(String.format("\n奥林匹斯胜场: %d  |  泰坦胜场: %d\n", godWins, titanWins));
        sb.append(String.format("奥林匹斯胜率: %.1f%%\n", godWins * 100.0 / records.size()));

        JTextArea textArea = new JTextArea(sb.toString());
        textArea.setFont(new Font("微软雅黑", Font.PLAIN, 13));
        textArea.setEditable(false);
        JScrollPane scrollPane = new JScrollPane(textArea);
        scrollPane.setPreferredSize(new Dimension(450, 350));

        JOptionPane pane = new JOptionPane(scrollPane, JOptionPane.INFORMATION_MESSAGE);
        JDialog dialog = pane.createDialog(frame, "战绩查询");
        dialog.setModal(false);
        dialog.setVisible(true);

        try {
            Thread.sleep(500);
            saveScreenshot(dialog, "/workspace/screenshot_records.png");
        } catch (Exception e) {
            e.printStackTrace();
        }
        dialog.dispose();
    }

    private static JButton createStyledButton(String text, Color bgColor) {
        JButton btn = new JButton(text);
        btn.setFont(new Font("微软雅黑", Font.BOLD, 12));
        btn.setBackground(bgColor);
        btn.setForeground(Color.WHITE);
        btn.setFocusPainted(false);
        btn.setBorderPainted(false);
        btn.setCursor(new Cursor(Cursor.HAND_CURSOR));
        btn.setPreferredSize(new Dimension(110, 32));
        return btn;
    }

    private static JLabel createStyledLabel(String text) {
        JLabel label = new JLabel(text);
        label.setFont(new Font("微软雅黑", Font.BOLD, 13));
        label.setForeground(TEXT_COLOR);
        return label;
    }

    private static TitledBorder createTitledBorder(String title) {
        TitledBorder border = BorderFactory.createTitledBorder(
                BorderFactory.createLineBorder(ACCENT_COLOR, 1),
                title);
        border.setTitleFont(new Font("微软雅黑", Font.BOLD, 13));
        border.setTitleColor(ACCENT_COLOR);
        return border;
    }

    private static void saveScreenshot(Window window, String path) throws Exception {
        Rectangle rect = window.getBounds();
        BufferedImage image = new BufferedImage(rect.width, rect.height, BufferedImage.TYPE_INT_RGB);
        window.paint(image.getGraphics());
        ImageIO.write(image, "png", new File(path));
        System.out.println("Saved: " + path);
    }
}
