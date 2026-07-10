/**
 * Zues类 - 宙斯角色
 * 表示希腊神话中的奥林匹斯众神之王
 */
public class Zues {
    // 成员变量：生命值
    private int HP;

    /**
     * 无参构造方法
     * 创建宙斯对象时HP默认初始值为1000
     */
    public Zues() {
        this.HP = 1000;
    }

    /**
     * 带参数构造方法
     * @param HP 指定的生命值
     */
    public Zues(int HP) {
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
     * 攻击泰坦
     * 随机生成0-70之间的整数伤害，扣除泰坦的HP
     * @param titan 泰坦对象
     */
    public void attack(Titan titan) {
        // 随机生成0-70之间的伤害值
        int damage = (int)(Math.random() * 71); // 0到70，共71个数

        // 扣除泰坦的HP
        titan.setHP(titan.getHP() - damage);

        // 输出攻击结果
        System.out.println("【宙斯攻击泰坦】宙斯对泰坦造成了 " + damage + " 点伤害，泰坦剩余HP: " + titan.getHP());
    }
}