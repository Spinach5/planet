package com.hbut.exp4;

/**
 * 神器识别类
 * 使用方法重载实现对不同类型神器的识别
 */
public class ArtifactDetector {

    /**
     * 识别雷霆权杖
     * @param scepter 雷霆权杖对象
     */
    public static void detect(ThunderScepter scepter) {
        System.out.println("【神器识别】类型：雷霆权杖（攻击型神器）");
        System.out.println("【持有者】宙斯（奥林匹斯众神之王）");
        System.out.println(scepter.toString());
    }

    /**
     * 识别智慧之盾
     * @param shield 智慧之盾对象
     */
    public static void detect(WisdomShield shield) {
        System.out.println("【神器识别】类型：智慧之盾（防御型神器）");
        System.out.println("【持有者】雅典娜（智慧与战争女神）");
        System.out.println(shield.toString());
    }

    /**
     * 识别海神三叉戟
     * @param trident 海神三叉戟对象
     */
    public static void detect(SeaTrident trident) {
        System.out.println("【神器识别】类型：海神三叉戟（攻防兼备型神器）");
        System.out.println("【持有者】波塞冬（海洋之神）");
        System.out.println(trident.toString());
    }
}
