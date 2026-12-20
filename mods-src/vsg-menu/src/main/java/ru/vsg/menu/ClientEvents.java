package ru.vsg.menu;

import net.minecraft.client.Minecraft;
import net.neoforged.neoforge.client.event.ClientPlayerNetworkEvent;
import net.minecraft.client.gui.screens.TitleScreen;
import net.neoforged.neoforge.client.event.ClientTickEvent;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.ScreenEvent;

@EventBusSubscriber(modid = VsgMenuMod.MOD_ID, value = Dist.CLIENT)
public final class ClientEvents {
    private ClientEvents() {
    }

    @SubscribeEvent
    public static void tick(ClientTickEvent.Post event) {
        StartupConnection.tick(Minecraft.getInstance());
    }

    @SubscribeEvent
    public static void joined(ClientPlayerNetworkEvent.LoggingIn event) {
        StartupConnection.joined();
    }

    @SubscribeEvent
    public static void onScreenOpening(ScreenEvent.Opening event) {
        if (Boolean.getBoolean("vsg.menu.disabled")) {
            return;
        }
        if (event.getNewScreen() != null && event.getNewScreen().getClass() == TitleScreen.class) {
            VsgMenuMod.LOGGER.info("[VSG] Replacing vanilla title screen with VsgTitleScreen");
            event.setNewScreen(new VsgTitleScreen());
        }
    }
}
