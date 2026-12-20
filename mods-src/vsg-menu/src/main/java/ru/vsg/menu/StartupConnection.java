package ru.vsg.menu;

import net.minecraft.Util;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.DisconnectedScreen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.ConnectScreen;
import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.client.multiplayer.resolver.ServerAddress;

/** Wait for the loading overlay, then allow one retry on a network timeout. */
final class StartupConnection {
    static final String ADDRESS = "createwelt.play.ski";
    private static boolean connecting;
    private static boolean retried;
    private static boolean pending = Boolean.getBoolean("vsg.autoConnect");
    private static long readyAt;
    private static Screen menu;

    static void tick(Minecraft client) {
        Screen current = client.screen;
        if (connecting && current instanceof DisconnectedScreen failure) {
            connecting = false;
            String reason = failure.getNarrationMessage().getString().toLowerCase(java.util.Locale.ROOT);
            boolean timeout = reason.contains("timed out") || reason.contains("timeout")
                    || reason.contains("время ожидания") || reason.contains("время подключения");
            VsgMenuMod.LOGGER.warn("[VSG] Connection failed: {}", timeout ? "timeout" : "see disconnect screen");
            if (timeout && !retried && menu != null) {
                retried = true;
                pending = true;
                readyAt = 0;
                client.setScreen(menu);
            }
            return;
        }
        if (connecting && (current instanceof TitleScreen || current instanceof VsgTitleScreen)) {
            connecting = false;
        }
        if (!pending) return;
        if (client.level != null || client.getConnection() != null || current instanceof ConnectScreen
                || (menu != null && menu != current)) {
            pending = false;
            return;
        }
        if (!(current instanceof VsgTitleScreen || current instanceof TitleScreen)
                || client.getOverlay() != null) {
            readyAt = 0;
            return;
        }
        menu = current;
        if (readyAt == 0) {
            readyAt = Util.getMillis() + 5000;
            VsgMenuMod.LOGGER.info("[VSG] Resources loaded. Waiting 5 seconds before connecting");
            return;
        }
        if (Util.getMillis() < readyAt) return;
        connect(client, current);
    }

    static float progress() {
        if (!pending || readyAt == 0) return 0f;
        return Math.max(0f, Math.min(1f, 1f - (readyAt - Util.getMillis()) / 5000f));
    }

    static void connect(Minecraft client, Screen current) {
        pending = false;
        menu = current;
        String address = ADDRESS;
        if (!client.allowsMultiplayer() || !ServerAddress.isValidAddress(address)) {
            VsgMenuMod.LOGGER.warn("[VSG] Cannot connect: multiplayer unavailable or invalid server address");
            return;
        }
        VsgMenuMod.LOGGER.info("[VSG] Connecting to {}", address);
        connecting = true;
        var data = new ServerData("CreateWelt", address, ServerData.Type.OTHER);
        ConnectScreen.startConnecting(current, client, ServerAddress.parseString(address), data, false, null);
    }

    static int countdown() {
        return pending && readyAt != 0 ? Math.max(1, (int) Math.ceil((readyAt - Util.getMillis()) / 1000.0)) : 0;
    }

    static void joined() {
        if (connecting) VsgMenuMod.LOGGER.info("[VSG] Player joined CreateWelt");
        connecting = false;
        pending = false;
        menu = null;
    }

    static void cancel() {
        pending = false;
    }
}
