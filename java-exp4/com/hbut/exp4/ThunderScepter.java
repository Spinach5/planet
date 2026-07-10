package com.hbut.exp4;

import java.util.Random;

/**
 * 雷霆权杖
 * 宙斯所持神器，只具备攻击能力
 */
public class ThunderScepter extends DivineArtifact implements Attackable {
    // 持有者名称
    private String owner = "宙斯";

    // 无参构造方法
    public ThunderScepter() {
        super();
        setArtifactName("雷霆权杖");
        // 攻击力为MAX_POWER/2到MAX_POWER的随机整数
        int attack = DivineArtifact.MAX_POWER / 2 + new Random().nextInt(DivineArtifact.MAX_POWER / 2 + 1);
        setAttackPower(attack);
        setDefensePower(0);
    }

    // 有参构造方法
    public ThunderScepter(String artifactName, int attackPower, int defensePower) {
        super(artifactName, attackPower, defensePower);
    }

    @Override
    public int releaseDivinePower() {
        String desc = "【雷霆权杖】天穹震颤，万钧雷霆汇聚于权杖之尖！" +
                "宙斯高举神器，轰鸣的闪电撕裂奥林匹斯的天空，" +
                "炽白的电光如神罚般倾泻而下，毁灭一切胆敢挑战神威的敌人！";
        System.out.println(desc);
        int power = getAttackPower() + getDefensePower();
        System.out.println("神力值（攻击+防御）：" + getAttackPower() + " + " + getDefensePower() + " = " + power);
        return power;
    }

    @Override
    public int attack() {
        System.out.println("雷霆权杖发动攻击，造成 " + getAttackPower() + " 点雷电伤害！");
        return getAttackPower();
    }

    public String getOwner() {
        return owner;
    }

    public void setOwner(String owner) {
        this.owner = owner;
    }

    @Override
    public String toString() {
        return "ThunderScepter{artifactName='" + getArtifactName() + "', attackPower=" + getAttackPower() +
                ", defensePower=" + getDefensePower() + ", owner='" + owner + "'}";
    }
}
