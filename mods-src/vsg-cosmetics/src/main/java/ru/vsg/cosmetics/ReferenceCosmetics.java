package ru.vsg.cosmetics;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;

import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Renders the exact Bedrock geometry shipped by the reference Millida mod. */
final class ReferenceCosmetics {
    private static final float BODY_HEIGHT = 24.0f;
    private static final float SCALE = 0.05625f;
    private static final int[] FACE_NORTH = {6, 2, 0, 4};
    private static final int[] FACE_SOUTH = {3, 7, 5, 1};
    private static final int[] FACE_EAST = {7, 6, 4, 5};
    private static final int[] FACE_WEST = {2, 3, 1, 0};
    private static final int[] FACE_UP = {7, 3, 2, 6};
    private static final int[] FACE_DOWN = {4, 0, 1, 5};

    private record Quad(float[] positions, float[] uvs) {
    }

    private record Model(ResourceLocation texture, List<Quad> quads) {
    }

    private static final Map<String, Model> CACHE = new HashMap<>();

    private ReferenceCosmetics() {
    }

    static void render(PoseStack pose, MultiBufferSource buffers, int light, String key, float y, float z, float scale, boolean emissive) {
        Model model = model(key);
        if (model == null) return;
        pose.pushPose();
        pose.translate(0.0f, y, z);
        pose.scale(scale, scale, -scale);
        VertexConsumer consumer = buffers.getBuffer(
            emissive ? RenderType.entityTranslucentEmissive(model.texture()) : RenderType.entityTranslucent(model.texture())
        );
        for (Quad quad : model.quads()) quad(pose, consumer, light, quad);
        pose.popPose();
    }

    private static Model model(String key) {
        if (CACHE.containsKey(key)) return CACHE.get(key);
        String file;
        String texture;
        switch (key) {
            case "wings_demon" -> {
                file = "/assets/vsgcosmetics/cosmetics/wings_demon.geo.json";
                texture = "textures/cosmetic/wings_demon.png";
            }
            case "wings_violet" -> {
                file = "/assets/vsgcosmetics/cosmetics/wings_violet.geo.json";
                texture = "textures/cosmetic/wings_violet.png";
            }
            case "crown" -> {
                file = "/assets/vsgcosmetics/cosmetics/crown.geo.json";
                texture = "textures/cosmetic/crown.png";
            }
            default -> {
                return null;
            }
        }
        Model model = load(file, texture);
        CACHE.put(key, model);
        return model;
    }

    private static Model load(String file, String texture) {
        try (var stream = ReferenceCosmetics.class.getResourceAsStream(file)) {
            if (stream == null) return null;
            JsonObject root = JsonParser.parseReader(new InputStreamReader(stream, StandardCharsets.UTF_8)).getAsJsonObject();
            JsonArray geometry = root.getAsJsonArray("minecraft:geometry");
            if (geometry == null || geometry.isEmpty()) return null;
            JsonObject body = geometry.get(0).getAsJsonObject();
            JsonObject description = body.has("description") ? body.getAsJsonObject("description") : new JsonObject();
            int texW = intOf(description, "texture_width", 64);
            int texH = intOf(description, "texture_height", 64);
            List<Quad> quads = new ArrayList<>();
            JsonArray bones = body.getAsJsonArray("bones");
            if (bones == null) return null;
            for (JsonElement boneElement : bones) {
                JsonObject bone = boneElement.getAsJsonObject();
                float[] bonePivot = vec(bone, "pivot", 0, 0, 0);
                bonePivot[1] = BODY_HEIGHT - bonePivot[1];
                JsonArray cubes = bone.getAsJsonArray("cubes");
                if (cubes == null) continue;
                for (JsonElement cubeElement : cubes) {
                    JsonObject cube = cubeElement.getAsJsonObject();
                    addCube(cube, bone, bonePivot, texW, texH, quads);
                }
            }
            return new Model(ResourceLocation.fromNamespaceAndPath(VsgCosmeticsMod.MOD_ID, texture), quads);
        } catch (Exception error) {
            VsgCosmeticsMod.LOGGER.warn("[VSG] cosmetic model {} failed: {}", file, error.getMessage());
            return null;
        }
    }

    private static void addCube(JsonObject cube, JsonObject bone, float[] bonePivot, int texW, int texH, List<Quad> quads) {
        float[] origin = vec(cube, "origin", 0, 0, 0);
        float[] size = vec(cube, "size", 0, 0, 0);
        float inflate = 0.02f;
        float x0 = origin[0] - inflate;
        float x1 = origin[0] + size[0] + inflate;
        float y0 = origin[1] - inflate;
        float y1 = origin[1] + size[1] + inflate;
        float z0 = origin[2] - inflate;
        float z1 = origin[2] + size[2] + inflate;
        boolean mirror = boolOf(cube, "mirror", false) || boolOf(bone, "mirror", false);
        if (mirror) {
            float swap = x0;
            x0 = x1;
            x1 = swap;
        }
        float[][] corners = new float[8][3];
        int at = 0;
        for (int xi = 0; xi < 2; xi++) {
            for (int yi = 0; yi < 2; yi++) {
                for (int zi = 0; zi < 2; zi++) {
                    corners[at++] = new float[] {xi == 0 ? x0 : x1, yi == 0 ? y0 : y1, zi == 0 ? z0 : z1};
                }
            }
        }
        float[] rotation = vec(cube, "rotation", 0, 0, 0);
        if (rotation[0] != 0 || rotation[1] != 0 || rotation[2] != 0) {
            float[] pivot = vec(cube, "pivot", 0, 0, 0);
            for (float[] corner : corners) {
                turn(corner, pivot, -rotation[0], rotation[1], -rotation[2]);
            }
        }
        for (float[] corner : corners) {
            corner[0] -= bonePivot[0];
            corner[1] = BODY_HEIGHT - corner[1] - bonePivot[1];
            corner[2] -= bonePivot[2];
        }
        face(cube, "north", FACE_NORTH, corners, mirror, texW, texH, quads);
        face(cube, "south", FACE_SOUTH, corners, mirror, texW, texH, quads);
        face(cube, "east", FACE_EAST, corners, mirror, texW, texH, quads);
        face(cube, "west", FACE_WEST, corners, mirror, texW, texH, quads);
        face(cube, "up", FACE_UP, corners, mirror, texW, texH, quads);
        face(cube, "down", FACE_DOWN, corners, mirror, texW, texH, quads);
    }

    private static void face(JsonObject cube, String face, int[] order, float[][] corners, boolean mirror, int texW, int texH, List<Quad> quads) {
        float[] rect = rect(cube, face);
        if (rect == null) return;
        float u1 = rect[0], v1 = rect[1], u2 = rect[2], v2 = rect[3];
        if (Math.max(u1, u2) / texW <= 1e-4f || Math.min(u1, u2) / texW >= 1.0f - 1e-4f) return;
        if (Math.max(v1, v2) / texH <= 1e-4f || Math.min(v1, v2) / texH >= 1.0f - 1e-4f) return;
        float[][] uv = {
            {u2 / texW, v1 / texH},
            {u1 / texW, v1 / texH},
            {u1 / texW, v2 / texH},
            {u2 / texW, v2 / texH}
        };
        float[] positions = new float[12];
        float[] uvs = new float[8];
        for (int at = 0; at < 4; at++) {
            int from = mirror ? 3 - at : at;
            float[] corner = corners[order[from]];
            positions[at * 3] = corner[0];
            positions[at * 3 + 1] = corner[1];
            positions[at * 3 + 2] = corner[2];
            uvs[at * 2] = uv[from][0];
            uvs[at * 2 + 1] = uv[from][1];
        }
        quads.add(new Quad(positions, uvs));
    }

    private static float[] rect(JsonObject cube, String face) {
        JsonElement uv = cube.get("uv");
        if (uv != null && uv.isJsonObject()) {
            JsonObject perFace = uv.getAsJsonObject();
            String key = face.equals("east") ? "west" : face.equals("west") ? "east" : face;
            if (!perFace.has(key) || !perFace.get(key).isJsonObject()) return null;
            JsonObject body = perFace.getAsJsonObject(key);
            if (!body.has("uv")) return null;
            float[] base = vec(body, "uv", 0, 0, 0, 2);
            float[] size = body.has("uv_size") ? vec(body, "uv_size", 0, 0, 0, 2) : new float[] {0, 0};
            return new float[] {base[0], base[1], base[0] + size[0], base[1] + size[1]};
        }
        float[] base = uv != null && uv.isJsonArray() ? vec(cube, "uv", 0, 0, 0, 2) : new float[] {0, 0};
        float[] size = vec(cube, "size", 0, 0, 0, 3);
        float sx = Math.abs(size[0]), sy = Math.abs(size[1]), sz = Math.abs(size[2]);
        return switch (face) {
            case "up" -> new float[] {base[0] + sz, base[1], base[0] + sz + sx, base[1] + sz};
            case "down" -> new float[] {base[0] + sz + sx, base[1] + sz, base[0] + sz + sx + sx, base[1]};
            case "west" -> new float[] {base[0], base[1] + sz, base[0] + sz, base[1] + sz + sy};
            case "north" -> new float[] {base[0] + sz, base[1] + sz, base[0] + sz + sx, base[1] + sz + sy};
            case "east" -> new float[] {base[0] + sz + sx, base[1] + sz, base[0] + sz + sx + sz, base[1] + sz + sy};
            default -> new float[] {base[0] + sz + sx + sz, base[1] + sz, base[0] + sz + sx + sz + sx, base[1] + sz + sy};
        };
    }

    private static void quad(PoseStack pose, VertexConsumer consumer, int light, Quad quad) {
        float[] p = quad.positions();
        float[] uv = quad.uvs();
        PoseStack.Pose last = pose.last();
        for (int at = 0; at < 4; at++) {
            consumer.addVertex(last.pose(), p[at * 3], p[at * 3 + 1], p[at * 3 + 2])
                .setColor(0xF2FFFFFF)
                .setUv(uv[at * 2], 1.0f - uv[at * 2 + 1])
                .setOverlay(OverlayTexture.NO_OVERLAY)
                .setLight(light)
                .setNormal(last, 0.0f, 0.0f, 1.0f);
        }
        for (int at = 3; at >= 0; at--) {
            consumer.addVertex(last.pose(), p[at * 3], p[at * 3 + 1], p[at * 3 + 2])
                .setColor(0xF2FFFFFF)
                .setUv(uv[at * 2], 1.0f - uv[at * 2 + 1])
                .setOverlay(OverlayTexture.NO_OVERLAY)
                .setLight(light)
                .setNormal(last, 0.0f, 0.0f, -1.0f);
        }
    }

    private static void turn(float[] point, float[] pivot, float rx, float ry, float rz) {
        float x = point[0] - pivot[0];
        float y = point[1] - pivot[1];
        float z = point[2] - pivot[2];
        double cos = Math.cos(Math.toRadians(rx));
        double sin = Math.sin(Math.toRadians(rx));
        float y1 = (float) (y * cos - z * sin);
        float z1 = (float) (y * sin + z * cos);
        cos = Math.cos(Math.toRadians(ry));
        sin = Math.sin(Math.toRadians(ry));
        float x2 = (float) (x * cos + z1 * sin);
        float z2 = (float) (-x * sin + z1 * cos);
        cos = Math.cos(Math.toRadians(rz));
        sin = Math.sin(Math.toRadians(rz));
        point[0] = (float) (x2 * cos - y1 * sin) + pivot[0];
        point[1] = (float) (x2 * sin + y1 * cos) + pivot[1];
        point[2] = z2 + pivot[2];
    }

    private static int intOf(JsonObject object, String key, int fallback) {
        return object.has(key) ? object.get(key).getAsInt() : fallback;
    }

    private static boolean boolOf(JsonObject object, String key, boolean fallback) {
        return object.has(key) ? object.get(key).getAsBoolean() : fallback;
    }

    private static float[] vec(JsonObject object, String key, float x, float y, float z) {
        return vec(object, key, x, y, z, 3);
    }

    private static float[] vec(JsonObject object, String key, float x, float y, float z, int length) {
        if (!object.has(key) || !object.get(key).isJsonArray()) {
            return length == 2 ? new float[] {x, y} : new float[] {x, y, z};
        }
        JsonArray array = object.getAsJsonArray(key);
        if (length == 2) return new float[] {array.get(0).getAsFloat(), array.get(1).getAsFloat()};
        return new float[] {
            array.size() > 0 ? array.get(0).getAsFloat() : x,
            array.size() > 1 ? array.get(1).getAsFloat() : y,
            array.size() > 2 ? array.get(2).getAsFloat() : z
        };
    }
}
