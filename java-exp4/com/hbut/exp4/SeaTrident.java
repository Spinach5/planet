package com.hbut.exp4;

import java.util.Random;

/**
 * 海神三叉戟
 * 波塞冬所持神器，兼具攻击与防御双重能力
 */
public class SeaTrident extends DivineArtifact implements Attackable, Defensible {
    // 持有者名称
    private String owner = "波塞冬";

    // 无参构造方法
    public SeaTrident() {
        super();
        setArtifactName("海神三叉戟");
        // 攻击力为0到MAX_POWER/2的随机整数
        int attack = new Random().nextInt(DivineArtifact.MAX_POWER / 2 + 1);
        setAttackPower(attack);
        // 防御力 = MAX_POWER - 攻击力
        setDefensePower(DivineArtifact.MAX_POWER - attack);
    }

    // 有参构造方法
    public SeaTrident(String artifactName, int attackPower, int defensePower) {
        super(artifactName, attackPower, defensePower);
    }

    @Override
    public int releaseDivinePower() {
        String desc = "【海神三叉戟】深海咆哮，巨浪滔天！波塞冬挥动三叉戟，" +
                "狂澜如万马奔腾席卷战场，戟锋所指，即是毁灭；戟身所守，便是永恒。" +
                "海洋的愤怒与庇护同在，攻防一体，无可匹敌！";
        System.out.println(desc);
        int power = getAttackPower() + getDefensePower();
        System.out.println("神力值（攻击+防御）：" + getAttackPower() + " + " + getDefensePower() + " = " + power);
        return power;
    }

    @Override
    public int attack() {
        System.out.println("海神三叉戟发动攻击，造成 " + getAttackPower() + " 点海洋伤害！");
        return getAttackPower();
    }

    @Override
    public int defense() {
        System.out.println("海神三叉戟展开防御，抵御 " + getDefensePower() + " 点伤害！");
        return getDefensePower();
    }

    public String getOwner() {
        return owner;
    }

    public void setOwner(String owner) {
        this.owner = owner;
    }

    @Override
    public String toString() {
        return "SeaTrident{artifactName='" + getArtifactName() + "', attackPower=" + getAttackPower() +
                ", defensePower=" + getDefensePower() + ", owner='" + owner + "'}";
    }
}
