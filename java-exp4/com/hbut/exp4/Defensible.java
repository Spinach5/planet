package com.hbut.exp4;

/**
 * 防御能力接口
 * 具备防御能力的神器需实现此接口
 */
public interface Defensible {
    /**
     * 计算并返回神器的防御能力数值
     * @return 防御能力数值
     */
    int defense();
}
