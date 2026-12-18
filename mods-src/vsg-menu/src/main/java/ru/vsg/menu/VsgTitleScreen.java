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

public class VsgTitleScreen extends Screen {
    private static final ResourceLocation LOGO =
            ResourceLocation.fromNamespaceAndPath(VsgMenuMod.MOD_ID, "textures/gui/logo.png");
    private static final ResourceLocation[] BACKGROUNDS = {
            ResourceLocation.fromNamespaceAndPath(VsgMenuMod.MOD_ID, "textures/gui/backgrounds/bg1.png"),
            ResourceLocation.fromNamespaceAndPath(VsgMenuMod.MOD_ID, "textures/gui/backgrounds/bg2.png"),
            ResourceLocation.fromNamespaceAndPath(VsgMenuMod.MOD_ID, "textures/gui/backgrounds/bg3.png"),
            ResourceLocation.fromNamespaceAndPath(VsgMenuMod.MOD_ID, "textures/gui/backgrounds/bg4.png")
    };
    private static final int TEX_W = 1920;
    private static final int TEX_H = 1080;
    private static final long SWAP_MS = 15000L;
    private static final long FADE_MS = 1900L;

    private final String username = System.getProperty("vsg.username", "Игрок");
    private final String server = System.getProperty("vsg.server", "createwelt.play.ski:25565");
    private final String launcherVersion = System.getProperty("vsg.launcher", "1.0.0");
    private final String boostPreset = System.getProperty("vsg.boost", "off");
    private final long openedAt = Util.getMillis();

    private int index;
    private int nextIndex = -1;
    private long switchStart;
    private long lastSwap;
    private boolean initialised;

    public VsgTitleScreen() {
        super(Component.translatable("vsgmenu.title"));
    }

    private boolean compact() {
        return this.height < 340 || this.width < 620;
    }

    private int panelWidth() {
        if (compact()) {
            return Math.max(170, Math.min(260, this.width - 120));
        }
        return Math.max(290, Math.min(380, this.width / 3));
    }

    private int buttonHeight() {
        return compact() ? 28 : 40;
    }

    private int buttonGap() {
        return compact() ? 5 : 10;
    }

    private int buttonsStartY() {
        int total = buttonHeight() * 5 + buttonGap() * 4;
        return Math.max(compact() ? 8 : 58, (this.height - total) / 2);
    }

    @Override
    protected void init() {
        this.clearWidgets();
        long now = Util.getMillis();
        if (!this.initialised) {
            this.initialised = true;
            this.lastSwap = now;
            this.index = (int) (now / SWAP_MS) % BACKGROUNDS.length;
        }

        int panelW = panelWidth();
        int panelX = this.width - panelW;
        int buttonW = compact() ? panelW - 26 : Math.min(310, panelW - 46);
        int buttonX = panelX + (panelW - buttonW) / 2;
        int h = buttonHeight();
        int gap = buttonGap();
        int startY = buttonsStartY();

        int cyan = 0xFF22D3EE;
        int violet = 0xFF8B5CF6;
        int pink = 0xFFE879F9;

        this.addRenderableWidget(new VsgMenuButton(buttonX, startY, buttonW, h,
                Component.translatable("vsgmenu.singleplayer"),
                b -> this.minecraft.setScreen(new SelectWorldScreen(this)), cyan, ">"));

        this.addRenderableWidget(new VsgMenuButton(buttonX, startY + (h + gap), buttonW, h,
                Component.translatable("vsgmenu.multiplayer"),
                b -> this.minecraft.setScreen(new JoinMultiplayerScreen(this)), violet, "+"));

        this.addRenderableWidget(new VsgMenuButton(buttonX, startY + (h + gap) * 2, buttonW, h,
                Component.translatable("vsgmenu.settings"),
                b -> this.minecraft.setScreen(new OptionsScreen(this, this.minecraft.options)), 0xFF3B82F6, "*"));

        this.addRenderableWidget(new VsgMenuButton(buttonX, startY + (h + gap) * 3, buttonW, h,
                Component.translatable("vsgmenu.mods"),
                b -> this.minecraft.setScreen(new net.neoforged.neoforge.client.gui.ModListScreen(this)), pink, "~"));

        this.addRenderableWidget(new VsgMenuButton(buttonX, startY + (h + gap) * 4, buttonW, h,
                Component.translatable("vsgmenu.exit"),
                b -> this.minecraft.setScreen(new ConfirmScreen(confirmed -> {
                    if (confirmed) {
                        this.minecraft.stop();
                    } else {
                        this.minecraft.setScreen(this);
                    }
                }, Component.translatable("vsgmenu.exit.title"), Component.translatable("vsgmenu.exit.message"))),
                0xFFF43F5E, "x"));

        VsgMenuMod.LOGGER.info("[VSG] VsgTitleScreen initialised at {}x{} (compact={})", this.width, this.height, compact());
    }

    @Override
    public void tick() {
        long now = Util.getMillis();
        if (this.nextIndex < 0 && now - this.lastSwap >= SWAP_MS) {
            this.nextIndex = (this.index + 1) % BACKGROUNDS.length;
            this.switchStart = now;
        }
        if (this.nextIndex >= 0 && now - this.switchStart >= FADE_MS) {
            this.index = this.nextIndex;
            this.nextIndex = -1;
            this.lastSwap = now;
        }
    }

    @Override
    public void renderBackground(GuiGraphics graphics, int mouseX, int mouseY, float partialTick) {
        long now = Util.getMillis();
        float intro = Mth.clamp((now - this.openedAt) / 600.0F, 0.0F, 1.0F);
        float fade = 0.0F;
        if (this.nextIndex >= 0) {
            float t = Mth.clamp((now - this.switchStart) / (float) FADE_MS, 0.0F, 1.0F);
            fade = t * t * (3.0F - 2.0F * t);
        }

        drawCover(graphics, BACKGROUNDS[this.index], intro);
        if (this.nextIndex >= 0) {
            drawCover(graphics, BACKGROUNDS[this.nextIndex], fade);
        }

        graphics.fillGradient(0, 0, this.width, this.height, 0x22000510, 0xE600030A);
        graphics.fillGradient(0, 0, this.width, this.height / 3, 0x99000000, 0x00000000);
        graphics.fillGradient(0, this.height - this.height / 3, this.width, this.height, 0x00000000, 0xCC000000);

        int panelW = panelWidth();
        int panelX = this.width - panelW;
        graphics.fillGradient(panelX, 0, this.width, this.height, 0x990A0A1E, 0xEE07071A);
        graphics.fill(panelX, 0, panelX + 1, this.height, 0x7738BDF8);
        graphics.fill(panelX + 1, 0, panelX + 2, this.height, 0x228B5CF6);
        graphics.fill(panelX, 0, this.width, 1, 0x5567E8F9);
        graphics.fill(panelX, this.height - 1, this.width, this.height, 0x558B5CF6);

        drawParticles(graphics, now);
        drawBranding(graphics, panelX);
        drawRightPanelText(graphics, panelX, panelW);
    }

    private void drawCover(GuiGraphics graphics, ResourceLocation texture, float alpha) {
        float scale = Math.max(this.width / (float) TEX_W, this.height / (float) TEX_H);
        int drawW = Math.round(TEX_W * scale);
        int drawH = Math.round(TEX_H * scale);
        int x = (this.width - drawW) / 2;
        int y = (this.height - drawH) / 2;

        RenderSystem.enableBlend();
        RenderSystem.defaultBlendFunc();
        RenderSystem.setShaderColor(1.0F, 1.0F, 1.0F, Mth.clamp(alpha, 0.0F, 1.0F));
        graphics.blit(texture, x, y, drawW, drawH, 0.0F, 0.0F, TEX_W, TEX_H, TEX_W, TEX_H);
        RenderSystem.setShaderColor(1.0F, 1.0F, 1.0F, 1.0F);
        RenderSystem.disableBlend();
    }

    private void drawParticles(GuiGraphics graphics, long now) {
        for (int i = 0; i < 42; i++) {
            float seed = i * 97.13F;
            float speed = 6.0F + (i % 7) * 2.2F;
            float x = (seed * 37.0F + now * 0.0025F * speed) % (this.width + 120) - 60;
            float y = this.height + 20 - ((seed * 13.0F + now * 0.006F * speed) % (this.height + 160));
            float twinkle = 0.35F + 0.65F * (float) ((Math.sin(now * 0.0018 + i) + 1.0D) * 0.5D);
            int alpha = (int) (26 * twinkle);
            int color = (i % 3 == 0) ? 0x67E8F9 : ((i % 3 == 1) ? 0x8B5CF6 : 0xE879F9);
            int argb = (alpha << 24) | color;
            int size = (i % 5 == 0) ? 3 : 2;
            graphics.fill((int) x, (int) y, (int) x + size, (int) y + size, argb);
        }
    }

    private void drawBranding(GuiGraphics graphics, int panelX) {
        boolean compact = compact();
        int left = compact ? 24 : 58;
        int logoSize = compact ? 44 : 86;

        if (compact) {
            graphics.fill(left - 6, left - 6, left + logoSize + 6, left + logoSize + 6, 0x3338BDF8);
            graphics.blit(LOGO, left, left, logoSize, logoSize, 0.0F, 0.0F, 512, 512, 512, 512);
            graphics.drawString(this.font, "VSG", left + logoSize + 12, left + 4, 0xFF67E8F9, true);
            graphics.drawString(this.font, "CreateWelt", left + logoSize + 12, left + 18, 0xFFFFFFFF, true);
            graphics.drawString(this.font, "1.21.1 · NeoForge", left + logoSize + 12, left + 32, 0xFF9FB6E8, true);
            graphics.drawString(this.font, "FPS " + this.minecraft.getFps(), left, this.height - 40, 0xFF67E8F9, true);
            graphics.drawString(this.font, this.server, left, this.height - 26, 0x889FB6E8, true);
            return;
        }

        graphics.fill(58 - 12, 58 - 12, 58 + 98, 58 + 98, 0x221F6FAF);
        graphics.fill(58 - 4, 58 - 4, 58 + 90, 58 + 90, 0x3338BDF8);
        graphics.blit(LOGO, 58, 58, 86, 86, 0.0F, 0.0F, 512, 512, 512, 512);
        graphics.drawString(this.font, "VSG", 58 + 104, 58 + 8, 0xFF67E8F9, true);

        float scale = 2.45F;
        int maxTitleWidth = Math.max(90, panelX - left - 24);
        if (this.font.width("CreateWelt") * scale > maxTitleWidth) {
            scale = Math.max(1.0F, maxTitleWidth / (float) this.font.width("CreateWelt"));
        }
        graphics.pose().pushPose();
        graphics.pose().scale(scale, scale, 1.0F);
        int titleX = (int) (left / scale);
        int titleY = (int) (156 / scale);
        graphics.drawString(this.font, "Create", titleX, titleY, 0xFF67E8F9, true);
        graphics.drawString(this.font, "Welt", titleX + this.font.width("Create"), titleY, 0xFFE879F9, true);
        graphics.pose().popPose();

        graphics.fill(58, 208, 58 + 330, 209, 0x6648B7F7);
        graphics.drawString(this.font, "MINECRAFT 1.21.1  ·  NEOFORGE", 58, 220, 0xFF9FB6E8, true);

        if (this.height >= 460) {
            int chipWidth = Math.min(270, Math.max(150, panelX - 90));
            int chipY = 252;
            drawChip(graphics, 58, chipY, chipWidth, 30, 0xFF22D3EE, "Сервер: " + this.server);
            drawChip(graphics, 58, chipY + 38, Math.min(190, chipWidth), 30, 0xFF8B5CF6, "Игрок: " + this.username);
            drawChip(graphics, 58, chipY + 76, 120, 30, 0xFFE879F9, "FPS: " + this.minecraft.getFps());
            drawChip(graphics, 58, chipY + 114, 190, 30, 0xFF3B82F6, "Буст: " + this.boostPreset);
        }

        int bottom = this.height - 48;
        graphics.drawString(this.font, "VSG-CreateWelt Launcher v" + this.launcherVersion, 58, bottom, 0x99FFFFFF, true);
        graphics.drawString(this.font, "NeoForge 21.1.268 · offline mode", 58, bottom + 14, 0x669AA0C5, true);
        graphics.drawString(this.font, "createwelt.play.ski", 58, bottom + 28, 0x5567E8F9, true);
    }

    private void drawChip(GuiGraphics graphics, int x, int y, int width, int height, int accent, String text) {
        graphics.fill(x, y, x + width, y + height, 0x9910142A);
        graphics.fill(x, y, x + 3, y + height, accent);
        graphics.fill(x, y, x + width, y + 1, 0x4448B7F7);
        graphics.drawString(this.font, text, x + 12, y + (height - 8) / 2, 0xFFDDE4FF, true);
    }

    private void drawRightPanelText(GuiGraphics graphics, int panelX, int panelW) {
        boolean compact = compact();
        int headerY = compact ? 10 : Math.max(24, buttonsStartY() - 44);
        graphics.drawString(this.font, "ГЛАВНОЕ МЕНЮ", panelX + 18, headerY, 0xFF67E8F9, true);
        graphics.fill(panelX + 18, headerY + 13, panelX + 108, headerY + 14, 0x8838BDF8);

        if (!compact && this.height >= 470) {
            graphics.drawString(this.font, "Приятной игры на CreateWelt", panelX + 30, headerY + 24, 0x669AA0C5, true);
            int cardX = panelX + 24;
            int cardW = panelW - 48;
            int cardY = this.height - 108;
            graphics.fill(cardX, cardY, cardX + cardW, cardY + 74, 0x7710142A);
            graphics.fill(cardX, cardY, cardX + 3, cardY + 74, 0xFF67E8F9);
            graphics.drawString(this.font, "Сервер", cardX + 14, cardY + 12, 0xFF9AA0C5, true);
            graphics.drawString(this.font, this.server, cardX + 14, cardY + 28, 0xFFFFFFFF, true);
            graphics.drawString(this.font, "Render Distance: " + this.minecraft.options.renderDistance().get(),
                    cardX + 14, cardY + 46, 0xAA9FB6E8, true);
            int fps = this.minecraft.getFps();
            int fpsColor = fps >= 100 ? 0xFF4ADE80 : (fps >= 60 ? 0xFFFACC15 : 0xFFFB7185);
            graphics.drawString(this.font, "FPS: " + fps, cardX + cardW - 60, cardY + 46, fpsColor, true);
            graphics.drawString(this.font, "Esc — не закрывает меню  ·  F11 — полный экран",
                    panelX + 30, this.height - 26, 0x447F8DB8, false);
        }
    }

    @Override
    public void render(GuiGraphics graphics, int mouseX, int mouseY, float partialTick) {
        super.render(graphics, mouseX, mouseY, partialTick);
    }

    @Override
    public boolean isPauseScreen() {
        return false;
    }

    @Override
    public boolean shouldCloseOnEsc() {
        return false;
    }

    @Override
    public void onClose() {
        // Keep the title screen open.
    }
}
