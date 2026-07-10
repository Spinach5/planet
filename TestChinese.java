import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

public class TestChinese {
    public static void main(String[] args) throws Exception {
        System.setProperty("java.awt.headless", "true");

        Font customFont = null;
        try {
            File fontFile = new File("/tmp/SourceHanSansSC.otf");
            if (fontFile.exists()) {
                customFont = Font.createFont(Font.TRUETYPE_FONT, fontFile);
                GraphicsEnvironment ge = GraphicsEnvironment.getLocalGraphicsEnvironment();
                ge.registerFont(customFont);
                System.out.println("Custom font loaded: " + customFont.getFontName());
            }
        } catch (Exception e) {
            System.out.println("Failed to load custom font: " + e.getMessage());
        }

        BufferedImage img = new BufferedImage(600, 300, BufferedImage.TYPE_INT_RGB);
        Graphics2D g2d = img.createGraphics();
        g2d.setColor(Color.WHITE);
        g2d.fillRect(0, 0, 600, 300);
        g2d.setColor(Color.BLACK);

        if (customFont != null) {
            g2d.setFont(customFont.deriveFont(24f));
            g2d.drawString("测试中文显示 - 奥林匹斯诸神征讨泰坦", 20, 50);
        } else {
            g2d.setFont(new Font("SansSerif", Font.PLAIN, 24));
            g2d.drawString("Test Chinese (no font found)", 20, 50);
        }

        String[] fontNames = GraphicsEnvironment.getLocalGraphicsEnvironment()
                .getAvailableFontFamilyNames();
        int y = 100;
        g2d.setFont(new Font("SansSerif", Font.PLAIN, 14));
        for (String name : fontNames) {
            g2d.drawString(name, 20, y);
            y += 18;
            if (y > 280) break;
        }

        g2d.dispose();
        ImageIO.write(img, "png", new File("/tmp/test_chinese.png"));
        System.out.println("Saved test image");
    }
}
