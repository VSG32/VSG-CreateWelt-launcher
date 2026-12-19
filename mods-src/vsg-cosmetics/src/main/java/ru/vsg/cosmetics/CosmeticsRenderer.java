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

    private static final ResourceLocation HALO =
        ResourceLocation.fromNamespaceAndPath(VsgCosmeticsMod.MOD_ID, "textures/cosmetic/halo.png");
    private static final ResourceLocation WINGS =
        ResourceLocation.fromNamespaceAndPath(VsgCosmeticsMod.MOD_ID, "textures/cosmetic/wings.png");
    private static final ResourceLocation CROWN =
        ResourceLocation.fromNamespaceAndPath(VsgCosmeticsMod.MOD_ID, "textures/cosmetic/crown.png");
    private static final ResourceLocation AURA =
        ResourceLocation.fromNamespaceAndPath(VsgCosmeticsMod.MOD_ID, "textures/cosmetic/aura.png");

    private CosmeticsRenderer() {
    }

    private record Cosmetic(String shape) {
    }

    private static Cosmetic cosmetic(String id) {
        return switch (id) {
            case "halo_cyan", "halo_emerald", "halo_amber" -> new Cosmetic("halo");
            case "wings_cyan", "wings_emerald", "wings_void" -> new Cosmetic("wings");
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
        float height = player.getBbHeight();
        float time = player.tickCount + event.getPartialTick();

        for (String id : items) {
            Cosmetic cosmetic = cosmetic(id);
            if (cosmetic == null) continue;
            switch (cosmetic.shape()) {
                case "halo" -> halo(pose, buffers, light, height, time);
                case "wings" -> wings(pose, buffers, light, height, time);
                case "hat" -> crown(pose, buffers, light, height);
                case "aura" -> aura(pose, buffers, light, time);
                default -> {
                }
            }
        }
    }

    private static void halo(PoseStack pose, MultiBufferSource buffers, int light, float height, float time) {
        float size = 13.0f * SCALE * 0.5f;
        pose.pushPose();
        pose.translate(0.0f, height + 0.095f + (float) Math.sin(time * 0.08f) * 0.006f, 0.0f);
        pose.mulPose(Axis.XP.rotationDegrees(90.0f));
        quad(pose, buffers.getBuffer(RenderType.entityTranslucentEmissive(HALO)), light, -size, -size, size, size, 0.0f, 0xE6FFFFFF);
        pose.popPose();
    }

    private static void wings(PoseStack pose, MultiBufferSource buffers, int light, float height, float time) {
        float size = 15.0f * SCALE * 0.5f;
        VertexConsumer consumer = buffers.getBuffer(RenderType.entityTranslucent(WINGS));
        pose.pushPose();
        pose.translate(0.0f, height * 0.619f, -2.75f * SCALE);
        pose.mulPose(Axis.ZP.rotationDegrees((float) Math.sin(time * 0.12f) * 2.5f));
        quad(pose, consumer, light, -size, -size, size, size, 0.0f, 0xE6FFFFFF);
        pose.popPose();
    }

    private static void crown(PoseStack pose, MultiBufferSource buffers, int light, float height) {
        float halfWidth = 7.0f * SCALE * 0.5f;
        float halfHeight = 5.0f * SCALE * 0.5f;
        VertexConsumer consumer = buffers.getBuffer(RenderType.entityTranslucent(CROWN));
        pose.pushPose();
        pose.translate(0.0f, height + 0.10f, 0.0f);
        quad(pose, consumer, light, -halfWidth, -halfHeight, halfWidth, halfHeight, 0.0f, 0xFFFFFFFF);
        pose.mulPose(Axis.YP.rotationDegrees(90.0f));
        quad(pose, consumer, light, -halfWidth, -halfHeight, halfWidth, halfHeight, 0.0f, 0xFFFFFFFF);
        pose.popPose();
    }

    private static void aura(PoseStack pose, MultiBufferSource buffers, int light, float time) {
        float pulse = (20.0f * SCALE * 0.5f) * (1.0f + (float) Math.sin(time * 0.1f) * 0.04f);
        pose.pushPose();
        pose.translate(0.0f, 0.006f, 0.0f);
        pose.mulPose(Axis.XP.rotationDegrees(90.0f));
        quad(pose, buffers.getBuffer(RenderType.entityTranslucentEmissive(AURA)), light, -pulse, -pulse, pulse, pulse, 0.0f, 0xD9FFFFFF);
        pose.popPose();
    }

    private static void quad(
        PoseStack pose,
        VertexConsumer consumer,
        int light,
        float x0,
        float y0,
        float x1,
        float y1,
        float z,
        int rgba
    ) {
        PoseStack.Pose last = pose.last();
        vertex(consumer, last, light, x0, y0, z, rgba, 0.0f, 1.0f, 0.0f, 0.0f, 1.0f);
        vertex(consumer, last, light, x1, y0, z, rgba, 1.0f, 1.0f, 0.0f, 0.0f, 1.0f);
        vertex(consumer, last, light, x1, y1, z, rgba, 1.0f, 0.0f, 0.0f, 0.0f, 1.0f);
        vertex(consumer, last, light, x0, y1, z, rgba, 0.0f, 0.0f, 0.0f, 0.0f, 1.0f);
        vertex(consumer, last, light, x0, y1, z, rgba, 0.0f, 0.0f, 0.0f, 0.0f, -1.0f);
        vertex(consumer, last, light, x1, y1, z, rgba, 1.0f, 0.0f, 0.0f, 0.0f, -1.0f);
        vertex(consumer, last, light, x1, y0, z, rgba, 1.0f, 1.0f, 0.0f, 0.0f, -1.0f);
        vertex(consumer, last, light, x0, y0, z, rgba, 0.0f, 1.0f, 0.0f, 0.0f, -1.0f);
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
