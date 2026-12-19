package ru.vsg.cosmetics;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.world.entity.player.Player;
import net.neoforged.fml.loading.FMLPaths;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public final class CosmeticConfig {
    private static final Path FILE = FMLPaths.CONFIGDIR.get().resolve("vsg-cosmetics.json");
    private static volatile boolean enabled = true;
    private static volatile Map<String, List<String>> players = Map.of();
    private static long lastModified = -1L;
    private static int ticks;

    private CosmeticConfig() {
    }

    public static boolean isEnabled() {
        return enabled;
    }

    public static void tick() {
        ticks++;
        if (ticks % 100 == 0) reload();
    }

    public static void reload() {
        try {
            if (!Files.exists(FILE)) return;
            long modified = Files.getLastModifiedTime(FILE).toMillis();
            if (modified == lastModified) return;
            lastModified = modified;
            JsonObject root = JsonParser.parseString(Files.readString(FILE)).getAsJsonObject();
            enabled = root.has("enabled") ? root.get("enabled").getAsBoolean() : true;
            Map<String, List<String>> next = new HashMap<>();
            if (root.has("players") && root.get("players").isJsonObject()) {
                for (Map.Entry<String, JsonElement> entry : root.getAsJsonObject("players").entrySet()) {
                    if (!entry.getValue().isJsonArray()) continue;
                    List<String> items = new ArrayList<>();
                    for (JsonElement item : entry.getValue().getAsJsonArray()) {
                        if (item.isJsonPrimitive() && item.getAsJsonPrimitive().isString()) {
                            items.add(item.getAsString());
                        }
                    }
                    next.put(entry.getKey().toLowerCase(Locale.ROOT), List.copyOf(items));
                }
            }
            players = Map.copyOf(next);
            VsgCosmeticsMod.LOGGER.info("[VSG] cosmetics config: {} players", players.size());
        } catch (Exception e) {
            VsgCosmeticsMod.LOGGER.warn("[VSG] cosmetics config failed: {}", e.getMessage());
        }
    }

    public static List<String> items(Player player) {
        if (!enabled || player == null) return List.of();
        String uuid = player.getUUID().toString().toLowerCase(Locale.ROOT);
        String nick = player.getGameProfile().getName().toLowerCase(Locale.ROOT);
        List<String> byUuid = players.get(uuid);
        if (byUuid != null) return byUuid;
        return players.getOrDefault(nick, List.of());
    }
}
