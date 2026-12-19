package ru.vsg.cosmetics;

import com.mojang.logging.LogUtils;
import net.neoforged.fml.common.Mod;
import org.slf4j.Logger;

@Mod(VsgCosmeticsMod.MOD_ID)
public final class VsgCosmeticsMod {
    public static final String MOD_ID = "vsgcosmetics";
    public static final Logger LOGGER = LogUtils.getLogger();

    public VsgCosmeticsMod() {
        CosmeticConfig.reload();
        LOGGER.info("[VSG] Cosmetics loaded (client-only)");
    }
}
