package com.hbut.exp4;

import java.util.Random;

/**
 * 智慧之盾
 * 雅典娜所持神器，只具备防御能力
 */
public class WisdomShield extends DivineArtifact implements Defensible {
    // 持有者名称
    private String owner = "雅典娜";

    // 无参构造方法
    public WisdomShield() {
        super();
        setArtifactName("智慧之盾");
        setAttackPower(0);
        // 防御力为MAX_POWER/2到MAX_POWER的随机整数
        int defense = DivineArtifact.MAX_POWER / 2 + new Random().nextInt(DivineArtifact.MAX_POWER / 2 + 1);
        setDefensePower(defense);
    }

    // 有参构造方法
    public WisdomShield(String artifactName, int attackPower, int defensePower) {
        super(artifactName, attackPower, defensePower);
    }

    @Override
    public int releaseDivinePower() {
        String desc = "【智慧之盾】神圣光辉自盾面流转，雅典娜以智慧为壁垒，" +
                "古老的符文逐一亮起，织就无可穿透的守护之网。" +
                "凡人之刃不可破，神魔之力亦难侵，此乃智慧女神的永恒庇佑！";
        System.out.println(desc);
        int power = getAttackPower() + getDefensePower();
        System.out.println("神力值（攻击+防御）：" + getAttackPower() + " + " + getDefensePower() + " = " + power);
        return power;
    }

    @Override
    public int defense() {
        System.out.println("智慧之盾展开防御，抵御 " + getDefensePower() + " 点伤害！");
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
        return "WisdomShield{artifactName='" + getArtifactName() + "', attackPower=" + getAttackPower() +
                ", defensePower=" + getDefensePower() + ", owner='" + owner + "'}";
    }
}
