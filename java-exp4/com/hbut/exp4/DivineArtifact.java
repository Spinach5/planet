package com.hbut.exp4;

/**
 * 抽象类：神器
 * 封装神器的基础属性，定义通用抽象方法
 */
public abstract class DivineArtifact {
    // 静态常量：神器属性上限
    public static final int MAX_POWER = 100;

    // 私有基础属性
    private String artifactName;
    private int attackPower;
    private int defensePower;

    // 无参构造方法
    public DivineArtifact() {
    }

    // 有参构造方法，子类可通过super调用
    public DivineArtifact(String artifactName, int attackPower, int defensePower) {
        this.artifactName = artifactName;
        this.attackPower = attackPower;
        this.defensePower = defensePower;
    }

    // Getter和Setter方法
    public String getArtifactName() {
        return artifactName;
    }

    public void setArtifactName(String artifactName) {
        this.artifactName = artifactName;
    }

    public int getAttackPower() {
        return attackPower;
    }

    public void setAttackPower(int attackPower) {
        this.attackPower = attackPower;
    }

    public int getDefensePower() {
        return defensePower;
    }

    public void setDefensePower(int defensePower) {
        this.defensePower = defensePower;
    }

    /**
     * 抽象方法：施展神力
     * 子类必须重写此方法，输出专属神话描述并返回神力值
     * @return 神力值（攻击力 + 防御力）
     */
    public abstract int releaseDivinePower();
}
