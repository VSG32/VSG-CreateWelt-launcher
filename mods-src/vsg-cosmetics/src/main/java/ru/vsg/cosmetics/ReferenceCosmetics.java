package ru.vsg.cosmetics;

import com.google.gson.Gson;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.mojang.math.Axis;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;
import org.joml.Vector3f;

import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.HashMap;

/** Local-space quads and pivots from scripts/export-cosmetics.mjs. */
final class ReferenceCosmetics {
    private record Quad(float[] positions, float[] uvs) {}
    private record Bone(int parent, float[] offset, float[] rotation, Quad[] quads, float[][] turn, float[][] move) {}
    private record Rig(Bone[] bones, float duration) {}
    record Item(String slot, String model, Rig rig) {}
    private record Wardrobe(Map<String,Item> items, Map<String,String> aliases) {}

    private static final Wardrobe DATA = load();
    private static final Map<String, ResourceLocation> TEXTURES = new HashMap<>();
    private static final Quad FLOOR = new Quad(new float[] {
        -10,23.9f,-10, 10,23.9f,-10, 10,23.9f,10, -10,23.9f,10
    }, new float[] {0,1, 1,1, 1,0, 0,0});

    private static Wardrobe load() {
        try (var stream = ReferenceCosmetics.class.getResourceAsStream("/assets/vsgcosmetics/wardrobe.json");
             var reader = new InputStreamReader(stream, StandardCharsets.UTF_8)) {
            return new Gson().fromJson(reader, Wardrobe.class);
        } catch (Exception e) {
            VsgCosmeticsMod.LOGGER.error("Cannot load VSG wardrobe", e);
            return new Wardrobe(Map.of(), Map.of());
        }
    }

    static Item lookup(String id) {
        return DATA.items.get(DATA.aliases.getOrDefault(id, id));
    }

    static void render(Item item, PoseStack stack, MultiBufferSource buffers, int light, float seconds) {
        var texture = TEXTURES.computeIfAbsent(item.model, name ->
            ResourceLocation.fromNamespaceAndPath(VsgCosmeticsMod.MOD_ID, "textures/cosmetic/" + name + ".png"));
        if (item.slot.equals("aura")) {
            draw(FLOOR, stack.last(), buffers.getBuffer(RenderType.entityTranslucentEmissive(texture)), light);
            return;
        }
        var vertices = buffers.getBuffer(RenderType.entityTranslucent(texture));
        var rig = item.rig;
        float time = rig.duration > 0 ? seconds % rig.duration : 0;
        drawChildren(rig.bones, -1, stack, vertices, light, time);
    }

    private static float sampleY(float[][] frames, float time) {
        if (frames.length == 0) return 0;
        for (int i = 1; i < frames.length; ++i) {
            float[] a = frames[i-1], b = frames[i];
            if (time <= b[0]) return a[2] + (b[2] - a[2]) * (time - a[0]) / (b[0] - a[0]);
        }
        return frames[frames.length-1][2];
    }

    private static void drawChildren(Bone[] bones, int parent, PoseStack stack, VertexConsumer vertices, int light, float time) {
        for (int i = parent + 1; i < bones.length; ++i) {
            var bone = bones[i];
            if (bone.parent != parent) continue;
            stack.pushPose();
            try {
                stack.translate(bone.offset[0], bone.offset[1] - sampleY(bone.move, time), bone.offset[2]);
                stack.mulPose(Axis.ZP.rotationDegrees(bone.rotation[2]));
                stack.mulPose(Axis.YP.rotationDegrees(bone.rotation[1]));
                stack.mulPose(Axis.XP.rotationDegrees(bone.rotation[0]));
                if (bone.turn.length > 0) stack.mulPose(Axis.YP.rotationDegrees(sampleY(bone.turn, time)));
                for (var quad : bone.quads) draw(quad, stack.last(), vertices, light);
                drawChildren(bones, i, stack, vertices, light, time);
            } finally {
                stack.popPose();
            }
        }
    }

    private static void draw(Quad quad, PoseStack.Pose pose, VertexConsumer vertices, int light) {
        float[] p = quad.positions, uv = quad.uvs;
        var normal = new Vector3f(p[3]-p[0], p[4]-p[1], p[5]-p[2])
            .cross(p[6]-p[0], p[7]-p[1], p[8]-p[2]).normalize();
        for (int i = 0; i < 4; i++) {
            vertices.addVertex(pose.pose(), p[i*3], p[i*3+1], p[i*3+2])
                .setColor(0xFFFFFFFF).setUv(uv[i*2], uv[i*2+1])
                .setOverlay(OverlayTexture.NO_OVERLAY).setLight(light)
                .setNormal(pose, normal.x, normal.y, normal.z);
        }
    }
}
