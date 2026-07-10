package com.hbut.exp4;

/**
 * 攻击能力接口
 * 具备攻击能力的神器需实现此接口
 */
public interface Attackable {
    /**
     * 计算并返回神器的攻击能力数值
     * @return 攻击能力数值
     */
    int attack();
}
