package ru.vsg.menu;

import com.mojang.blaze3d.systems.RenderSystem;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.util.Mth;

final class VsgMenuButton extends Button {
    enum Action { JOIN, SOLO, MULTI, SETTINGS, MODS, QUIT }
    private static final ResourceLocation SYMBOLS = ResourceLocation.fromNamespaceAndPath(VsgMenuMod.MOD_ID, "textures/gui/symbols.png");
    private final Action action;

    VsgMenuButton(int x, int y, int width, int height, Action action, Component label, OnPress onPress) {
        super(x, y, width, height, label, onPress, DEFAULT_NARRATION);
        this.action = action;
    }

    static void icon(GuiGraphics g, int index, int x, int y, int size, int color) {
        RenderSystem.enableBlend();
        RenderSystem.defaultBlendFunc();
        RenderSystem.setShaderColor((color >> 16 & 255) / 255f, (color >> 8 & 255) / 255f, (color & 255) / 255f, 1);
        g.blit(SYMBOLS, x, y, size, size, index * 96f, 0, 96, 96, 864, 96);
        RenderSystem.setShaderColor(1, 1, 1, 1);
        RenderSystem.disableBlend();
    }

    // Two stepped corners keep edges sharp at every Minecraft GUI scale.
    static void plate(GuiGraphics g, int x, int y, int w, int h, int color) {
        g.fill(x + 2, y, x + w - 2, y + h, color);
        g.fill(x, y + 2, x + 2, y + h - 2, color);
        g.fill(x + w - 2, y + 2, x + w, y + h - 2, color);
    }

    @Override
    protected void renderWidget(GuiGraphics g, int mouseX, int mouseY, float delta) {
        boolean hover = active && isHoveredOrFocused();
        boolean join = action == Action.JOIN;
        boolean quit = action == Action.QUIT;
        boolean paired = action == Action.SETTINGS || action == Action.MODS;
        int x = getX(), y = getY(), w = getWidth(), h = getHeight();
        int center = y + h / 2;
        int fg = !active ? 0xFF809199 : join ? 0xFF291B10 : quit && hover ? 0xFFFFBBA4 : 0xFFFFF8E9;
        int border = hover ? (quit ? 0xFFFF997B : 0xFFFFDC91) : join ? 0xFFFFD98C : 0xFF40555A;
        int bg = !active ? 0xFF23333A : join ? (hover ? 0xFFFFD789 : 0xFFF9B74A)
                : quit && hover ? 0xEC502624 : hover ? 0xF32C4247 : 0xE817292F;
        if (hover) plate(g, x - 2, y - 2, w + 4, h + 4, 0x30F6BC62);
        if (!quit || hover) {
            plate(g, x, y + 2, w, h, join ? 0xFF713B1A : 0x8803090C);
            plate(g, x, y, w, h, border);
            plate(g, x + 1, y + 1, w - 2, h - 2, bg);
            if (join && active) {
                g.fillGradient(x + 2, y + 1, x + w - 2, y + h - 1, 0x65FFF5B2, 0x28E47118);
                g.fill(x + 3, y + 1, x + w - 3, y + 2, 0xFFFFE6A1);
                int progress = (int) ((w - 4) * StartupConnection.progress());
                if (progress > 0) g.fill(x + 2, y + h - 3, x + 2 + progress, y + h - 1, 0xFF865127);
            }
        }

        int size = Mth.clamp(h / 2, 10, 16);
        int inset = paired ? 7 : 10;
        int ink = join ? fg : hover ? border : quit ? 0xFFDAC4B2 : 0xFFEAC88D;
        icon(g, action.ordinal(), x + inset, center - size / 2, size, ink);
        var font = Minecraft.getInstance().font;
        int seconds = join ? StartupConnection.countdown() : 0;
        Component label = seconds > 0 ? Component.translatable("vsgmenu.countdown", seconds) : getMessage();
        int textX = x + inset + size + (paired ? 5 : 8);
        int available = x + w - textX - (paired || quit ? 5 : 23);
        float scale = Math.min(join && h >= 30 ? 1.18f : 1f, available / (float) Math.max(1, font.width(label)));
        g.pose().pushPose();
        g.pose().translate(textX, center - 4 * scale, 0);
        g.pose().scale(scale, scale, 1);
        g.drawString(font, label, 0, 0, quit && !hover ? 0xFFD8CCBD : fg, false);
        g.pose().popPose();
        if (!paired && !quit) icon(g, 6, x + w - (hover ? 17 : 20), center - 6, 12, join ? fg : hover ? border : 0xFF83999B);
    }
}
