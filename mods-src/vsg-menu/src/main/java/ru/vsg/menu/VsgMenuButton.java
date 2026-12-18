package ru.vsg.menu;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.Button;
import net.minecraft.network.chat.Component;

public class VsgMenuButton extends Button {
    private final int accent;
    private final String glyph;

    public VsgMenuButton(int x, int y, int width, int height, Component message, OnPress onPress, int accent, String glyph) {
        super(x, y, width, height, message, onPress, Button.DEFAULT_NARRATION);
        this.accent = accent;
        this.glyph = glyph;
    }

    @Override
    protected void renderWidget(GuiGraphics graphics, int mouseX, int mouseY, float partialTick) {
        boolean hovered = this.isHoveredOrFocused();
        int x = getX();
        int y = getY();
        int w = getWidth();
        int h = getHeight();

        if (hovered) {
            graphics.fill(x - 4, y - 4, x + w + 4, y + h + 4, 0x3322D3EE);
            graphics.fill(x - 1, y - 1, x + w + 1, y + h + 1, 0x6648B7F7);
        }

        int background = hovered ? 0xE6161238 : 0xB30A0E22;
        graphics.fill(x, y, x + w, y + h, background);
        graphics.fill(x, y, x + w, y + 1, hovered ? 0xFF67E8F9 : 0x7754C7F5);
        graphics.fill(x, y + h - 1, x + w, y + h, 0x4422D3EE);
        graphics.fill(x, y, x + 3, y + h, accent);

        graphics.fill(x + 16, y + h / 2 - 7, x + 18, y + h / 2 + 7, hovered ? 0xFF67E8F9 : 0x6638BDF8);

        int textColor = hovered ? 0xFFFFFFFF : 0xFFDDE4FF;
        graphics.drawString(Minecraft.getInstance().font, this.getMessage(), x + 28, y + (h - 8) / 2, textColor, true);
        graphics.drawString(Minecraft.getInstance().font, this.glyph, x + w - 22, y + (h - 8) / 2, hovered ? 0xFFE879F9 : 0x8838BDF8, true);

        if (hovered) {
            graphics.fill(x + w - 1, y + 4, x + w, y + h - 4, 0xAAE879F9);
        }
    }
}
