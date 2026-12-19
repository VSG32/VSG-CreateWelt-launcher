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
    private static final ResourceLocation WHITE =
        ResourceLocation.fromNamespaceAndPath(VsgCosmeticsMod.MOD_ID, "textures/cosmetic/white.png");

    private CosmeticsRenderer() {
    }

    private record Cosmetic(String shape, int inner, int outer) {
    }

    private static Cosmetic cosmetic(String id) {
        return switch (id) {
            case "halo_cyan" -> new Cosmetic("halo", 0xFF22D3EE, 0xFF67E8F9);
            case "halo_emerald" -> new Cosmetic("halo", 0xFF10B981, 0xFF6EE7B7);
            case "halo_amber" -> new Cosmetic("halo", 0xFFF59E0B, 0xFFFCD34D);
            case "wings_cyan" -> new Cosmetic("wings", 0xFF38BDF8, 0xFF6366F1);
            case "wings_emerald" -> new Cosmetic("wings", 0xFF10B981, 0xFF22D3EE);
            case "wings_void" -> new Cosmetic("wings", 0xFF334155, 0xFF6366F1);
            case "hat_crown" -> new Cosmetic("hat", 0xFFFBBF24, 0xFFF59E0B);
            case "aura_cyan" -> new Cosmetic("aura", 0xFF22D3EE, 0xFF6366F1);
            default -> null;
        };
    }

    public static void render(RenderPlayerEvent.Post event) {
        Player player = event.getEntity();
        List<String> items = CosmeticConfig.items(player);
        if (items.isEmpty()) return;

        PoseStack pose = event.getPoseStack();
        MultiBufferSource buffers = event.getMultiBufferSource();
        VertexConsumer consumer = buffers.getBuffer(RenderType.entityTranslucent(WHITE));
        int light = event.getPackedLight();
        float height = player.getBbHeight();
        float time = player.tickCount + event.getPartialTick();

        for (String id : items) {
            Cosmetic cosmetic = cosmetic(id);
            if (cosmetic == null) continue;
            switch (cosmetic.shape()) {
                case "halo" -> halo(pose, consumer, light, height, time, cosmetic);
                case "wings" -> wings(pose, consumer, light, height, time, cosmetic);
                case "hat" -> hat(pose, consumer, light, height, cosmetic);
                case "aura" -> aura(pose, consumer, light, time, cosmetic);
                default -> {
                }
            }
        }
    }

    private static void halo(PoseStack pose, VertexConsumer consumer, int light, float height, float time, Cosmetic cosmetic) {
        pose.pushPose();
        pose.translate(0.0f, height + 0.42f + (float) Math.sin(time * 0.08f) * 0.03f, 0.0f);
        pose.mulPose(Axis.XP.rotationDegrees(90.0f));
        quad(pose, consumer, light, -0.5f, -0.5f, 0.5f, 0.5f, 0.0f, cosmetic.outer(), 0.9f);
        pose.popPose();
    }

    private static void wings(PoseStack pose, VertexConsumer consumer, int light, float height, float time, Cosmetic cosmetic) {
        float flap = (float) Math.sin(time * 0.12f) * 10.0f;
        for (int side = -1; side <= 1; side += 2) {
            pose.pushPose();
            pose.translate(side * 0.16f, height * 0.62f, 0.27f);
            pose.mulPose(Axis.YP.rotationDegrees(side * (24.0f + flap)));
            pose.mulPose(Axis.ZP.rotationDegrees(side * 8.0f));
            quad(pose, consumer, light, 0.0f, -0.55f, side * 0.85f, 0.55f, 0.0f, cosmetic.inner(), 0.72f);
            pose.popPose();
        }
    }

    private static void hat(PoseStack pose, VertexConsumer consumer, int light, float height, Cosmetic cosmetic) {
        pose.pushPose();
        pose.translate(0.0f, height + 0.36f, 0.0f);
        pose.mulPose(Axis.YP.rotationDegrees(45.0f));
        quad(pose, consumer, light, -0.28f, -0.2f, 0.28f, 0.2f, 0.0f, cosmetic.outer(), 1.0f);
        pose.pushPose();
        pose.mulPose(Axis.YP.rotationDegrees(90.0f));
        quad(pose, consumer, light, -0.28f, -0.2f, 0.28f, 0.2f, 0.0f, cosmetic.inner(), 1.0f);
        pose.popPose();
        pose.popPose();
    }

    private static void aura(PoseStack pose, VertexConsumer consumer, int light, float time, Cosmetic cosmetic) {
        pose.pushPose();
        pose.translate(0.0f, 0.04f, 0.0f);
        pose.mulPose(Axis.XP.rotationDegrees(90.0f));
        float pulse = 0.72f + (float) Math.sin(time * 0.1f) * 0.08f;
        quad(pose, consumer, light, -pulse, -pulse, pulse, pulse, 0.0f, cosmetic.inner(), 0.35f);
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
        int color,
        float alpha
    ) {
        int a = Math.max(0, Math.min(255, (int) (alpha * 255.0f)));
        int rgba = (a << 24) | (color & 0x00FFFFFF);
        PoseStack.Pose last = pose.last();
        vertex(pose, consumer, last, light, x0, y0, z, rgba, 0.0f, 1.0f, 0.0f, 0.0f, 1.0f);
        vertex(pose, consumer, last, light, x1, y0, z, rgba, 1.0f, 1.0f, 0.0f, 0.0f, 1.0f);
        vertex(pose, consumer, last, light, x1, y1, z, rgba, 1.0f, 0.0f, 0.0f, 0.0f, 1.0f);
        vertex(pose, consumer, last, light, x0, y1, z, rgba, 0.0f, 0.0f, 0.0f, 0.0f, 1.0f);
        // Back side, so wings and halos are visible from both directions.
        vertex(pose, consumer, last, light, x0, y1, z, rgba, 0.0f, 0.0f, 0.0f, 0.0f, -1.0f);
        vertex(pose, consumer, last, light, x1, y1, z, rgba, 1.0f, 0.0f, 0.0f, 0.0f, -1.0f);
        vertex(pose, consumer, last, light, x1, y0, z, rgba, 1.0f, 1.0f, 0.0f, 0.0f, -1.0f);
        vertex(pose, consumer, last, light, x0, y0, z, rgba, 0.0f, 1.0f, 0.0f, 0.0f, -1.0f);
    }

    private static void vertex(
        PoseStack pose,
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
