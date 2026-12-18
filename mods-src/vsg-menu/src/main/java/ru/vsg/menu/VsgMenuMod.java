package ru.vsg.menu;

import com.mojang.logging.LogUtils;
import net.neoforged.fml.common.Mod;
import org.slf4j.Logger;

@Mod(VsgMenuMod.MOD_ID)
public final class VsgMenuMod {
    public static final String MOD_ID = "vsgmenu";
    public static final Logger LOGGER = LogUtils.getLogger();

    public VsgMenuMod() {
        LOGGER.info("[VSG] Custom CreateWelt main menu loaded");
    }
}
