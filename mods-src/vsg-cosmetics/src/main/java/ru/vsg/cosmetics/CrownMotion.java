package ru.vsg.cosmetics;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.util.Mth;

import java.util.Map;
import java.util.WeakHashMap;

/** Crown inertia is integrated once per client tick, independently of FPS and camera direction. */
final class CrownMotion {
    private static final Map<AbstractClientPlayer, CrownMotion> STATES = new WeakHashMap<>();
    private boolean grounded;
    private double lastY;
    private float oldLift, lift, velocity, oldShift, shift, oldTilt, tilt;

    private CrownMotion(AbstractClientPlayer player) {
        grounded = player.onGround();
        lastY = player.getY();
    }

    static void tick(Minecraft client) {
        if (client.level == null || !CosmeticConfig.isEnabled()) {
            STATES.clear();
            return;
        }
        if (client.isPaused()) return;
        for (AbstractClientPlayer p : client.level.players()) {
            if (p.isRemoved() || CosmeticConfig.items(p).stream().noneMatch(id -> id.equals("hat_crown") || id.startsWith("halo_"))) {
                STATES.remove(p);
                continue;
            }
            STATES.computeIfAbsent(p, CrownMotion::new).step(p);
        }
    }

    private void step(AbstractClientPlayer p) {
        oldLift = lift;
        oldShift = shift;
        oldTilt = tilt;
        boolean ground = p.onGround();
        double dy = p.getY() - lastY;
        lastY = p.getY();
        boolean walking = !p.isPassenger() && !p.isSwimming() && !p.isFallFlying() && !p.isInWater();
        if (walking && Math.abs(dy) < 1.5) {
            if (grounded && !ground && dy > 0.06) velocity = 1.05f;
            if (!grounded && ground) velocity = 0.42f;
        }
        grounded = ground;
        float speed = walking && ground ? Mth.clamp(p.walkAnimation.speed() * 1.4f, 0, 1) : 0;
        float stride = Mth.sin(p.walkAnimation.position() * 0.6662f);
        float sprint = p.isSprinting() ? speed : 0;
        float bob = speed * (0.12f + stride * stride * 0.40f);
        velocity = (velocity + (bob - lift) * 0.23f) * 0.74f;
        lift = Mth.clamp(lift + velocity, 0, 2.2f);
        if (lift == 0 && velocity < 0) velocity = 0;
        shift += (0.68f * sprint + 0.16f * speed * stride - shift) * 0.28f;
        tilt += (5.5f * sprint + 2.1f * speed * stride - tilt) * 0.32f;
    }

    static void apply(PoseStack pose, AbstractClientPlayer player, float partialTick) {
        var state = STATES.get(player);
        if (state == null) return;
        float lift = Mth.lerp(partialTick, state.oldLift, state.lift);
        float shift = Mth.lerp(partialTick, state.oldShift, state.shift);
        float tilt = Mth.lerp(partialTick, state.oldTilt, state.tilt);
        // Rotate around the band at the top of the head, not around the neck.
        pose.translate(shift, -8.55f - lift, 0);
        pose.mulPose(Axis.ZP.rotationDegrees(tilt));
        pose.translate(0, 8, 0);
    }
}
