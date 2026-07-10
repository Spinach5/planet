/**
 * Titan类 - 泰坦角色
 * 表示希腊神话中的泰坦神族角色
 */
public class Titan {
    // 成员变量：生命值
    private int HP;

    /**
     * 无参构造方法
     * 创建泰坦对象时HP默认初始值为700
     */
    public Titan() {
        this.HP = 700;
    }

    /**
     * 带参数构造方法
     * @param HP 指定的生命值
     */
    public Titan(int HP) {
        this.HP = HP;
    }

    /**
     * 获取生命值
     * @return 当前生命值
     */
    public int getHP() {
        return HP;
    }

    /**
     * 设置生命值
     * @param HP 新的生命值
     */
    public void setHP(int HP) {
        this.HP = HP;
    }

    /**
     * 攻击宙斯
     * 随机生成10-100之间的整数伤害，扣除宙斯的HP
     * @param zues 宙斯对象
     */
    public void attack(Zues zues) {
        // 随机生成10-100之间的伤害值
        int damage = (int)(Math.random() * 91) + 10; // 10到100，共91个数

        // 扣除宙斯的HP
        zues.setHP(zues.getHP() - damage);

        // 输出攻击结果
        System.out.println("【泰坦攻击宙斯】泰坦对宙斯造成了 " + damage + " 点伤害，宙斯剩余HP: " + zues.getHP());
    }
}