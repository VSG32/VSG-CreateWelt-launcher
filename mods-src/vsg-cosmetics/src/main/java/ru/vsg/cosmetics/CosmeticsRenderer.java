package ru.vsg.cosmetics;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.player.PlayerRenderer;
import java.util.HashSet;

public final class CosmeticsRenderer extends RenderLayer<AbstractClientPlayer, PlayerModel<AbstractClientPlayer>> {
    public CosmeticsRenderer(PlayerRenderer parent) {
        super(parent);
    }

    @Override
    public void render(PoseStack pose, MultiBufferSource buffers, int light, AbstractClientPlayer player,
                       float swing, float amount, float partialTick, float age, float yaw, float pitch) {
        if (player.isInvisible() || player.isSpectator()) return;
        var ids = CosmeticConfig.items(player);
        if (ids.isEmpty()) return;
        var occupied = new HashSet<String>();
        for (String id : ids) {
            var item = ReferenceCosmetics.lookup(id);
            if (item == null || !occupied.add(item.slot())) continue;
            pose.pushPose();
            try {
                switch (item.slot()) {
                    case "hat" -> getParentModel().head.translateAndRotate(pose);
                    case "wings" -> getParentModel().body.translateAndRotate(pose);
                    case "aura" -> {
                        if (player.isFallFlying() || player.isSwimming() || player.isPassenger()) continue;
                    }
                    default -> { continue; }
                }
                pose.scale(1f / 16, 1f / 16, 1f / 16);
                ReferenceCosmetics.render(item, pose, buffers, light, age / 20f);
            } finally {
                pose.popPose();
            }
        }
    }
}
