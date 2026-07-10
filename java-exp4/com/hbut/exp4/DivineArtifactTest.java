package com.hbut.exp4;

/**
 * 神器测试类
 * 使用多态统一管理和遍历神器对象
 */
public class DivineArtifactTest {

    public static void main(String[] args) {
        System.out.println("========================================");
        System.out.println("   奥林匹斯上古神器管理系统 v1.0");
        System.out.println("========================================\n");

        // 1. 创建抽象父类DivineArtifact类型数组，存入三种神器子类对象（多态）
        DivineArtifact[] artifacts = new DivineArtifact[3];
        artifacts[0] = new ThunderScepter();
        artifacts[1] = new WisdomShield();
        artifacts[2] = new SeaTrident();

        System.out.println(">>> 正在初始化三件上古神器...\n");

        int totalPower = 0;

        // 2. 使用foreach循环遍历数组
        for (DivineArtifact artifact : artifacts) {
            System.out.println("----------------------------------------");

            // 3. 使用ArtifactDetector识别神器（方法重载）
            if (artifact instanceof ThunderScepter) {
                ArtifactDetector.detect((ThunderScepter) artifact);
                // 调用接口方法
                ((ThunderScepter) artifact).attack();
            } else if (artifact instanceof WisdomShield) {
                ArtifactDetector.detect((WisdomShield) artifact);
                // 调用接口方法
                ((WisdomShield) artifact).defense();
            } else if (artifact instanceof SeaTrident) {
                ArtifactDetector.detect((SeaTrident) artifact);
                // 调用接口方法
                ((SeaTrident) artifact).attack();
                ((SeaTrident) artifact).defense();
            }

            System.out.println();

            // 4. 依托多态调用施展神力方法
            int power = artifact.releaseDivinePower();
            totalPower += power;

            System.out.println("当前神器神力值：" + power);
            System.out.println("----------------------------------------\n");
        }

        System.out.println("========================================");
        System.out.println("三件神器神力总和：" + totalPower);
        System.out.println("========================================");
    }
}
