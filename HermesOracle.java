import java.util.Scanner;

/**
 * 实验二：数据类型和控制结构
 * 功能：模拟赫尔墨斯对神谕信息进行验证和翻译
 * 作者：24软件4班 曾秦伟
 */
public class HermesOracle {
    
    // 希腊字母表（大写）
    private static final String GREEK_LETTERS = "ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ";
    
    // 希腊字母到中文音译的映射表
    private static final String[] CHINESE_TRANSLATIONS = {
        "阿尔法", "贝塔", "伽马", "德尔塔", "伊普西龙",
        "泽塔", "伊塔", "西塔", "约塔", "卡帕",
        "兰姆达", "米欧", "纽", "克西", "欧米克隆",
        "派", "柔", "西格玛", "陶", "宇普西龙",
        "弗爱", "凯", "普赛", "欧米伽"
    };
    
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in, "UTF-8");
        
        System.out.println("========== 神谕验证系统 ==========");
        System.out.println("请输入神谕信息：");
        String oracle = scanner.nextLine();
        
        // 验证神谕信息
        String validationResult = validateOracle(oracle);
        
        if (validationResult == null) {
            // 神谕合法，进行翻译
            System.out.println("\n验证结果：神谕信息合法");
            String translatedOracle = translateOracle(oracle);
            System.out.println("翻译结果：" + translatedOracle);
        } else {
            // 神谕不合法，输出错误原因
            System.out.println("\n验证结果：神谕信息不合法");
            System.out.println("不合法原因：" + validationResult);
        }
        
        scanner.close();
    }
    
    /**
     * 验证神谕信息是否合法
     * @param oracle 待验证的神谕字符串
     * @return 如果合法返回null，不合法返回错误原因字符串
     */
    private static String validateOracle(String oracle) {
        // 规则（1）：检查长度是否为10个字符
        if (oracle.length() != 10) {
            return "神谕信息长度必须为10个字符，当前长度为" + oracle.length() + "个字符";
        }
        
        // 规则（2）：检查前5个字符是否为希腊大写字母
        for (int i = 0; i < 5; i++) {
            char ch = oracle.charAt(i);
            if (GREEK_LETTERS.indexOf(ch) == -1) {
                return "第" + (i + 1) + "个字符'" + ch + "'不是合法的希腊大写字母";
            }
        }
        
        // 规则（3）：检查第6-9个字符是否为数字，且数值在1000-9999之间
        String numberStr = oracle.substring(5, 9);
        for (int i = 0; i < numberStr.length(); i++) {
            char ch = numberStr.charAt(i);
            if (!Character.isDigit(ch)) {
                return "第" + (6 + i) + "个字符'" + ch + "'不是数字";
            }
        }
        
        // 将数字字符串转换为整数并检查范围
        try {
            int number = Integer.parseInt(numberStr);
            if (number < 1000 || number > 9999) {
                return "数字部分" + number + "不在1000-9999范围内";
            }
        } catch (NumberFormatException e) {
            return "数字部分格式错误";
        }
        
        // 规则（4）：检查最后一个字符是否为*
        if (oracle.charAt(9) != '*') {
            return "最后一个字符必须为'*'，当前为'" + oracle.charAt(9) + "'";
        }
        
        // 所有规则都通过，返回null表示合法
        return null;
    }
    
    /**
     * 翻译神谕信息
     * @param oracle 合法的神谕字符串
     * @return 翻译后的神谕字符串
     */
    private static String translateOracle(String oracle) {
        StringBuilder result = new StringBuilder();
        
        // 翻译前5个希腊字母
        for (int i = 0; i < 5; i++) {
            char ch = oracle.charAt(i);
            int index = GREEK_LETTERS.indexOf(ch);
            result.append(CHINESE_TRANSLATIONS[index]);
        }
        
        // 添加数字部分和最后的*
        result.append(oracle.substring(5));
        
        return result.toString();
    }
}