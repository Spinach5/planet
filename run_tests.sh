#!/bin/bash
# 自动测试脚本

echo "========== 测试神谕验证系统 =========="
echo ""

# 测试合法神谕
echo "【测试1：合法神谕 - ΑΒΓΔΕ1234*】"
echo "ΑΒΓΔΕ1234*" | java -Dfile.encoding=UTF-8 HermesOracle
echo ""
echo "----------------------------------------"
echo ""

echo "【测试2：合法神谕 - ΖΗΘΙΚ5678*】"
echo "ΖΗΘΙΚ5678*" | java -Dfile.encoding=UTF-8 HermesOracle
echo ""
echo "----------------------------------------"
echo ""

echo "【测试3：合法神谕 - ΛΜΝΞΟ9999*】"
echo "ΛΜΝΞΟ9999*" | java -Dfile.encoding=UTF-8 HermesOracle
echo ""
echo "----------------------------------------"
echo ""

# 测试不合法神谕
echo "【测试4：不合法神谕 - 长度不足 ΑΒΓΔ1234*】"
echo "ΑΒΓΔ1234*" | java -Dfile.encoding=UTF-8 HermesOracle
echo ""
echo "----------------------------------------"
echo ""

echo "【测试5：不合法神谕 - 非希腊字母 ABCDE1234*】"
echo "ABCDE1234*" | java -Dfile.encoding=UTF-8 HermesOracle
echo ""
echo "----------------------------------------"
echo ""

echo "【测试6：不合法神谕 - 数字部分含字母 ΑΒΓΔΕ12A*】"
echo "ΑΒΓΔΕ12A*" | java -Dfile.encoding=UTF-8 HermesOracle
echo ""
echo "----------------------------------------"
echo ""

echo "【测试7：不合法神谕 - 数字不在范围 ΑΒΓΔΕ0123*】"
echo "ΑΒΓΔΕ0123*" | java -Dfile.encoding=UTF-8 HermesOracle
echo ""
echo "----------------------------------------"
echo ""

echo "【测试8：不合法神谕 - 最后字符错误 ΑΒΓΔΕ1234#】"
echo "ΑΒΓΔΕ1234#" | java -Dfile.encoding=UTF-8 HermesOracle
echo ""
echo "========================================"