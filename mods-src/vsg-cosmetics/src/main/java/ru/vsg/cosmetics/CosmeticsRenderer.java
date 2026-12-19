package ru.vsg.cosmetics;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.mojang.math.Axis;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.player.Player;
import net.neoforged.neoforge.client.event.RenderPlayerEvent;

import java.util.List;

public final class CosmeticsRenderer {
    private static final float SCALE = 0.05625f;
    private static final ResourceLocation AURA =
        ResourceLocation.fromNamespaceAndPath(VsgCosmeticsMod.MOD_ID, "textures/cosmetic/aura.png");

    private CosmeticsRenderer() {
    }

    private record Cosmetic(String shape) {
    }

    private static Cosmetic cosmetic(String id) {
        return switch (id) {
            case "halo_cyan", "halo_emerald", "halo_amber" -> new Cosmetic("halo");
            case "wings_cyan", "wings_emerald" -> new Cosmetic("wings");
            case "wings_void" -> new Cosmetic("wings_void");
            case "hat_crown" -> new Cosmetic("hat");
            case "aura_cyan" -> new Cosmetic("aura");
            default -> null;
        };
    }

    public static void render(RenderPlayerEvent.Post event) {
        Player player = event.getEntity();
        List<String> items = CosmeticConfig.items(player);
        if (items.isEmpty()) return;

        PoseStack pose = event.getPoseStack();
        MultiBufferSource buffers = event.getMultiBufferSource();
        int light = event.getPackedLight();
        float time = player.tickCount + event.getPartialTick();

        for (String id : items) {
            Cosmetic cosmetic = cosmetic(id);
            if (cosmetic == null) continue;
            switch (cosmetic.shape()) {
                case "halo" -> ReferenceCosmetics.render(pose, buffers, light, "crown", 2.075f, 0.0f, 1.2f * SCALE, true);
                case "hat" -> ReferenceCosmetics.render(pose, buffers, light, "crown", 2.025f, 0.0f, 1.1f * SCALE, false);
                case "wings" -> ReferenceCosmetics.render(pose, buffers, light, "wings_demon", 1.744f, 0.0f, 0.9f * SCALE, false);
                case "wings_void" -> ReferenceCosmetics.render(pose, buffers, light, "wings_violet", 2.25f, -0.45f, 0.9f * SCALE, false);
                case "aura" -> aura(pose, buffers, light, time);
                default -> {
                }
            }
        }
    }

    private static void aura(PoseStack pose, MultiBufferSource buffers, int light, float time) {
        float pulse = (20.0f * SCALE * 0.5f) * (1.0f + (float) Math.sin(time * 0.1f) * 0.04f);
        pose.pushPose();
        pose.translate(0.0f, 0.006f, 0.0f);
        pose.mulPose(Axis.XP.rotationDegrees(90.0f));
        quad(pose, buffers.getBuffer(RenderType.entityTranslucentEmissive(AURA)), light, -pulse, -pulse, pulse, pulse, 0xE6FFFFFF);
        pose.popPose();
    }

    private static void quad(PoseStack pose, VertexConsumer consumer, int light, float x0, float y0, float x1, float y1, int rgba) {
        PoseStack.Pose last = pose.last();
        vertex(consumer, last, light, x0, y0, 0.0f, rgba, 0.0f, 1.0f, 0.0f, 0.0f, 1.0f);
        vertex(consumer, last, light, x1, y0, 0.0f, rgba, 1.0f, 1.0f, 0.0f, 0.0f, 1.0f);
        vertex(consumer, last, light, x1, y1, 0.0f, rgba, 1.0f, 0.0f, 0.0f, 0.0f, 1.0f);
        vertex(consumer, last, light, x0, y1, 0.0f, rgba, 0.0f, 0.0f, 0.0f, 0.0f, 1.0f);
        vertex(consumer, last, light, x0, y1, 0.0f, rgba, 0.0f, 0.0f, 0.0f, 0.0f, -1.0f);
        vertex(consumer, last, light, x1, y1, 0.0f, rgba, 1.0f, 0.0f, 0.0f, 0.0f, -1.0f);
        vertex(consumer, last, light, x1, y0, 0.0f, rgba, 1.0f, 1.0f, 0.0f, 0.0f, -1.0f);
        vertex(consumer, last, light, x0, y0, 0.0f, rgba, 0.0f, 1.0f, 0.0f, 0.0f, -1.0f);
    }

    private static void vertex(
        VertexConsumer consumer,
        PoseStack.Pose last,
        int light,
        float x,
        float y,
        float z,
        int rgba,
        float u,
        float v,
        float nx,
        float ny,
        float nz
    ) {
        consumer.addVertex(last.pose(), x, y, z)
            .setColor(rgba)
            .setUv(u, v)
            .setOverlay(OverlayTexture.NO_OVERLAY)
            .setLight(light)
            .setNormal(last, nx, ny, nz);
    }
}
