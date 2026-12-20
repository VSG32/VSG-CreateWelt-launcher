package ru.vsg.menu;

import com.mojang.blaze3d.systems.RenderSystem;
import net.minecraft.Util;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.ConfirmScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.multiplayer.JoinMultiplayerScreen;
import net.minecraft.client.gui.screens.options.OptionsScreen;
import net.minecraft.client.gui.screens.worldselection.SelectWorldScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.util.Mth;
import net.neoforged.neoforge.client.gui.ModListScreen;

import static ru.vsg.menu.VsgMenuButton.Action.*;

public final class VsgTitleScreen extends Screen {
    private static ResourceLocation texture(String name) {
        return ResourceLocation.fromNamespaceAndPath(VsgMenuMod.MOD_ID, "textures/gui/" + name + ".png");
    }

    private static final ResourceLocation WORDMARK = texture("wordmark");
    private static final ResourceLocation SHADE = texture("shade");
    private static final ResourceLocation[] SCENES = {
        texture("backgrounds/bg4"), texture("backgrounds/bg2"),
        texture("backgrounds/bg1"), texture("backgrounds/bg3")
    };
    private static final int CYCLE = 22000;
    private static final int FADE = 1600;
    private final String username = System.getProperty("vsg.username", "Player");
    private final String version = System.getProperty("vsg.launcher", "");
    private final long opened = Util.getMillis();
    private int left, column, logoY, logoHeight, firstButton, buttonHeight, gap;

    public VsgTitleScreen() {
        super(Component.translatable("vsgmenu.title"));
    }

    @Override
    protected void init() {
        clearWidgets();
        left = Mth.clamp(width / 15, 15, 100);
        column = Mth.clamp(Math.min(width * 40 / 100, height * 7 / 10), 154, 256);
        logoHeight = column * 3 / 16;
        buttonHeight = Mth.clamp(height / 12, 19, 34);
        gap = Mth.clamp(height / 48, 4, 9);
        int primaryHeight = buttonHeight + 6;
        int total = logoHeight + 16 + gap * 2 + primaryHeight + 4 * (buttonHeight + gap);
        logoY = Math.max(28, (height - total) / 2);
        firstButton = logoY + logoHeight + 16 + 2 * gap;
        int y = firstButton;
        var join = addRenderableWidget(new VsgMenuButton(left, y, column, primaryHeight, JOIN,
                Component.translatable("vsgmenu.join"), b -> StartupConnection.connect(this.minecraft, this)));
        join.active = this.minecraft.allowsMultiplayer();
        y += primaryHeight + gap;
        addRenderableWidget(new VsgMenuButton(left, y, column, buttonHeight, SOLO,
                Component.translatable("vsgmenu.singleplayer"), b -> this.minecraft.setScreen(new SelectWorldScreen(this))));
        y += buttonHeight + gap;
        var multi = addRenderableWidget(new VsgMenuButton(left, y, column, buttonHeight, MULTI,
                Component.translatable("vsgmenu.multiplayer"), b -> this.minecraft.setScreen(new JoinMultiplayerScreen(this))));
        multi.active = join.active;
        y += buttonHeight + gap;
        int half = (column - gap) / 2;
        addRenderableWidget(new VsgMenuButton(left, y, half, buttonHeight, SETTINGS,
                Component.translatable("vsgmenu.settings"), b -> this.minecraft.setScreen(new OptionsScreen(this, this.minecraft.options))));
        addRenderableWidget(new VsgMenuButton(left + half + gap, y, column - half - gap, buttonHeight, MODS,
                Component.translatable("vsgmenu.mods"), b -> this.minecraft.setScreen(new ModListScreen(this))));
        y += buttonHeight + gap;
        addRenderableWidget(new VsgMenuButton(left, y, column, buttonHeight, QUIT,
                Component.translatable("vsgmenu.exit"), b -> this.minecraft.setScreen(new ConfirmScreen(confirmed -> {
                    if (confirmed) this.minecraft.stop();
                    else this.minecraft.setScreen(this);
                }, Component.translatable("vsgmenu.exit.title"), Component.translatable("vsgmenu.exit.message")))));
    }

    private void scene(GuiGraphics g, int index, float opacity, float phase) {
        float scale = Math.max(width / 1920f, height / 1080f) * (1.025f + 0.015f * phase);
        int w = Math.round(1920 * scale), h = Math.round(1080 * scale);
        int x = Math.round((width - w) * (0.73f + 0.07f * phase));
        RenderSystem.setShaderColor(1, 1, 1, opacity);
        g.blit(SCENES[index], x, (height - h) / 2, w, h, 0f, 0f, 1920, 1080, 1920, 1080);
    }

    @Override
    public void renderBackground(GuiGraphics g, int mx, int my, float delta) {
        long elapsed = Util.getMillis() - opened;
        int current = (int) (elapsed / CYCLE % SCENES.length);
        float phase = (elapsed % CYCLE) / (float) CYCLE;
        RenderSystem.enableBlend();
        RenderSystem.defaultBlendFunc();
        scene(g, current, 1, phase);
        if (elapsed % CYCLE > CYCLE - FADE) {
            float t = (elapsed % CYCLE - CYCLE + FADE) / (float) FADE;
            scene(g, (current + 1) % SCENES.length, t * t * (3 - 2 * t), 0);
        }
        RenderSystem.setShaderColor(1, 1, 1, 1);
        g.blit(SHADE, 0, 0, width, height, 0f, 0f, 1024, 4, 1024, 4);
        RenderSystem.disableBlend();
        g.fillGradient(0, 0, width, height / 3, 0x7F071119, 0x00071119);
        g.fillGradient(0, height / 2, width, height, 0x00081016, 0xEF081016);

        // A handful of sparks over the landscape. Keep the menu column clear.
        for (int i = 0; i < 21; i++) {
            double t = (elapsed / (10500.0 + i * 335) + i * 0.327) % 1;
            int x = (int) (width * (0.48 + 0.51 * ((i * 0.617) % 1)) + Math.sin(t * 7 + i) * 7);
            int y = (int) (height * (1.04 - 0.8 * t));
            int alpha = (int) (170 * Math.sin(t * Math.PI));
            g.fill(x - 1, y - 1, x + 2, y + 2, (alpha / 6 << 24) | 0xFFAD44);
            g.fill(x, y, x + 1, y + 1, (alpha << 24) | 0xFFDF80);
        }

        RenderSystem.enableBlend();
        RenderSystem.defaultBlendFunc();
        g.blit(WORDMARK, left - 2, logoY, column + 4, logoHeight, 0f, 0f, 1024, 192, 1024, 192);
        RenderSystem.disableBlend();
        int lineY = logoY + logoHeight + gap + 5;
        String edition = "1.21.1  /  NeoForge";
        int rule = (column - font.width(edition)) / 2 - 8;
        g.fill(left + 2, lineY, left + rule, lineY + 1, 0x998E784F);
        g.fill(left + column - rule, lineY, left + column - 2, lineY + 1, 0x998E784F);
        g.drawCenteredString(font, edition, left + column / 2, lineY - 4, 0xFFF8D79E);

        int top = Math.min(20, Math.max(7, (logoY - 13) / 2));
        VsgMenuButton.icon(g, 7, left, top, 11, 0xFFF3C379);
        g.drawString(font, font.plainSubstrByWidth(username, column - 18), left + 16, top + 2, 0xFFF5F1E8, true);
        String mark = "VSG" + (version.isEmpty() ? "" : "  /  " + version);
        int bx = width - left - font.width(mark);
        VsgMenuButton.plate(g, bx - 22, top - 4, font.width(mark) + 30, 20, 0xCD0D1C24);
        VsgMenuButton.icon(g, 8, bx - 17, top, 12, 0xFFFFCA74);
        g.drawString(font, mark, bx, top + 2, 0xFFF9E6C6, false);

        int bottom = height - Math.max(15, top + 7);
        String hint = StartupConnection.countdown() > 0 ? Component.translatable("vsgmenu.cancel").getString() : StartupConnection.ADDRESS;
        g.drawString(font, hint, left, bottom, 0xFFE5DAC1, true);
        String fps = minecraft.getFps() + " FPS";
        g.drawString(font, fps, width - left - font.width(fps), bottom, 0xFFCED8D9, true);
        for (int i = 0; i < SCENES.length; i++) {
            int x = width / 2 - 25 + i * 13;
            if (x > left + font.width(hint) + 8) g.fill(x, bottom + 3, x + 10, bottom + 5, i == current ? 0xFFFFBF5E : 0x779FB3B9);
        }
    }

    @Override
    public boolean keyPressed(int key, int scan, int mods) {
        if (key == 256 && StartupConnection.countdown() > 0) {
            StartupConnection.cancel();
            return true;
        }
        return super.keyPressed(key, scan, mods);
    }

    @Override public boolean isPauseScreen() { return false; }
    @Override public boolean shouldCloseOnEsc() { return false; }
    @Override public void onClose() {}
}
