package ru.vsg.cosmetics;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.LightTexture;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.phys.Vec3;
import net.neoforged.neoforge.client.event.RenderLevelStageEvent;

import java.util.ArrayDeque;
import java.util.Map;
import java.util.WeakHashMap;

/** Client-only world-space particles, with no packets or server-side entities. */
final class StepTrail {
    private static final RenderType TYPE = RenderType.entityTranslucentEmissive(
        ResourceLocation.fromNamespaceAndPath(VsgCosmeticsMod.MOD_ID, "textures/cosmetic/aura.png"));
    private static final int LIFE = 22;
    private static final int LIMIT = 384;
    private record Spark(AbstractClientPlayer owner, Vec3 start, Vec3 drift, long born, float size) {}
    private record Step(Vec3 position, int side) {}
    private static final ArrayDeque<Spark> sparks = new ArrayDeque<>();
    private static final Map<AbstractClientPlayer, Step> steps = new WeakHashMap<>();
    private static ClientLevel scene;

    static void tick(Minecraft client) {
        if (scene != client.level || !CosmeticConfig.isEnabled()) {
            sparks.clear();
            steps.clear();
            scene = client.level;
        }
        if (scene == null || client.player == null || client.isPaused() || !CosmeticConfig.isEnabled()) return;
        long tick = scene.getGameTime();
        sparks.removeIf(s -> tick - s.born >= LIFE || s.owner.isRemoved() || s.owner.isInvisible());
        for (AbstractClientPlayer p : scene.players()) {
            if (!p.onGround() || p.isInvisible() || p.isSpectator() || p.isPassenger() || p.isInWater()
                    || p.distanceToSqr(client.player) > 1024 || !CosmeticConfig.items(p).contains("aura_cyan")) {
                steps.remove(p);
                continue;
            }
            Step old = steps.get(p);
            Vec3 pos = p.position();
            if (old == null || pos.distanceToSqr(old.position) > 9) {
                steps.put(p, new Step(pos, 1));
                continue;
            }
            Vec3 delta = pos.subtract(old.position).multiply(1, 0, 1);
            if (delta.lengthSqr() < 0.48 * 0.48) continue;
            steps.put(p, new Step(pos, -old.side));
            Vec3 dir = delta.normalize();
            Vec3 side = new Vec3(dir.z, 0, -dir.x).scale(old.side);
            Vec3 foot = pos.add(side.scale(0.13)).add(0, 0.06, 0);
            for (int i = 0; i < 3; i++) {
                if (sparks.size() >= LIMIT) sparks.removeFirst();
                Vec3 drift = side.scale(0.07 + 0.11 * i).add(0, 0.19 + i * 0.14, 0).subtract(dir.scale(i * 0.08));
                sparks.addLast(new Spark(p, foot, drift, tick, i == 1 ? 0.12f : 0.08f));
            }
        }
    }

    static void render(RenderLevelStageEvent event) {
        if (event.getStage() != RenderLevelStageEvent.Stage.AFTER_PARTICLES || sparks.isEmpty()
                || scene == null || scene != Minecraft.getInstance().level) return;
        var buffers = Minecraft.getInstance().renderBuffers().bufferSource();
        var out = buffers.getBuffer(TYPE);
        var camera = event.getCamera();
        float partial = event.getPartialTick().getGameTimeDeltaPartialTick(false);
        PoseStack stack = event.getPoseStack();
        for (Spark s : sparks) {
            float age = (scene.getGameTime() - s.born + partial) / LIFE;
            if (age < 0 || age >= 1 || s.owner.isInvisible()) continue;
            Vec3 offset = s.start.add(s.drift.scale(age)).subtract(camera.getPosition());
            stack.pushPose();
            stack.translate(offset.x, offset.y, offset.z);
            stack.mulPose(camera.rotation());
            float r = s.size * (1 - 0.6f * age);
            int color = ((int) (255 * (1 - age * age)) << 24) | 0xFFFFFF;
            vertex(out, stack.last(), -r, -r, 0, 1, color);
            vertex(out, stack.last(), r, -r, 1, 1, color);
            vertex(out, stack.last(), r, r, 1, 0, color);
            vertex(out, stack.last(), -r, r, 0, 0, color);
            stack.popPose();
        }
        buffers.endBatch(TYPE);
    }

    private static void vertex(VertexConsumer out, PoseStack.Pose pose, float x, float y, float u, float v, int color) {
        out.addVertex(pose.pose(), x, y, 0).setColor(color).setUv(u,v)
            .setOverlay(OverlayTexture.NO_OVERLAY).setLight(LightTexture.FULL_BRIGHT).setNormal(pose, 0, 0, 1);
    }
}
