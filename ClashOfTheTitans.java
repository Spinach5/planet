/**
 * ClashOfTheTitans类 - 泰坦之战
 * 主程序入口，模拟宙斯与泰坦的终极对决
 */
public class ClashOfTheTitans {
    public static void main(String[] args) {
        // 创建宙斯对象与泰坦对象
        Zues zues = new Zues();  // 默认HP: 1000
        Titan titan = new Titan();  // 默认HP: 700

        System.out.println("========== 泰坦之战 开始 ==========");
        System.out.println("宙斯初始HP: " + zues.getHP());
        System.out.println("泰坦初始HP: " + titan.getHP());
        System.out.println("==================================\n");

        int round = 1; // 回合数

        // 使用do-while循环实现双方交替攻击
        do {
            System.out.println("---------- 第 " + round + " 回合 ----------");

            // 泰坦先攻击宙斯
            titan.attack(zues);

            // 判断宙斯是否战败
            if (zues.getHP() <= 0) {
                System.out.println("\n========== 战斗结束 ==========");
                System.out.println("【战败者】宙斯倒下了！");
                System.out.println("【胜利者】泰坦获得了最终胜利！");
                System.out.println("最终状态 - 泰坦剩余HP: " + titan.getHP());
                break;
            }

            // 宙斯反击泰坦
            zues.attack(titan);

            // 判断泰坦是否战败
            if (titan.getHP() <= 0) {
                System.out.println("\n========== 战斗结束 ==========");
                System.out.println("【战败者】泰坦倒下了！");
                System.out.println("【胜利者】宙斯获得了最终胜利！");
                System.out.println("最终状态 - 宙斯剩余HP: " + zues.getHP());
                break;
            }

            System.out.println(); // 空行分隔回合
            round++; // 回合数加1

        } while (zues.getHP() > 0 && titan.getHP() > 0); // 双方都存活时继续战斗
    }
}