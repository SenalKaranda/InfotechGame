/**
 * Sprite-stack shaders. One INSTANCE = one object. Its slices come from gl_VertexID:
 * vertex v → quad = v / 6, layer = quad / u_sub, sub-slice = quad % u_sub.
 * Each slice is a horizontal quad at height z, drawn through an orthographic camera,
 * so the depth buffer sorts every pixel (TECH §3.2).
 */
export const STACK_VS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 a_pos;      // world position of the pivot
layout(location = 1) in float a_yaw;
layout(location = 2) in vec3 a_size;     // w, d, h (voxels)
layout(location = 3) in vec3 a_atlas;    // u0, v0, cols
layout(location = 4) in vec2 a_pivot;    // local pivot
layout(location = 5) in float a_palRow;
layout(location = 6) in float a_pickId;
layout(location = 7) in float a_maxLayer;
layout(location = 8) in float a_flags;
layout(location = 9) in float a_vid;      // per-vertex index (divisor 0)

uniform mat4 u_viewProj;
uniform int u_sub;

out vec2 v_local;
flat out ivec2 v_sliceOrigin;
flat out ivec2 v_size;
flat out int v_palRow;
flat out int v_pickId;
flat out int v_flags;
flat out int v_sub;
flat out float v_yaw;

void main() {
  int vid = int(a_vid + 0.5);
  int quad = vid / 6;
  int corner = vid - quad * 6;
  int layer = quad / u_sub;
  int sub = quad - layer * u_sub;
  if (layer >= int(a_size.z) || float(layer) >= a_maxLayer) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec2 c = vec2(
    (corner == 1 || corner == 2 || corner == 4) ? 1.0 : 0.0,
    (corner == 2 || corner == 4 || corner == 5) ? 1.0 : 0.0);
  vec2 local = c * a_size.xy;
  vec2 rel = local - a_pivot;
  float cs = cos(a_yaw);
  float sn = sin(a_yaw);
  vec2 rot = vec2(rel.x * cs - rel.y * sn, rel.x * sn + rel.y * cs);
  float z = a_pos.z + float(layer) + float(sub + 1) / float(u_sub);
  gl_Position = u_viewProj * vec4(a_pos.xy + rot, z, 1.0);

  int cols = int(a_atlas.z);
  int w = int(a_size.x);
  int d = int(a_size.y);
  v_local = local;
  v_sliceOrigin = ivec2(int(a_atlas.x) + (layer % cols) * (w + 1), int(a_atlas.y) + (layer / cols) * (d + 1));
  v_size = ivec2(w, d);
  v_palRow = int(a_palRow);
  v_pickId = int(a_pickId);
  v_flags = int(a_flags);
  v_sub = sub;
  v_yaw = a_yaw;
}
`;

export const STACK_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

uniform highp sampler2D u_atlas;
uniform highp sampler2D u_palette;
uniform int u_pickMode;
uniform int u_sub;
uniform vec3 u_ambient;
uniform vec2 u_camToward;  // horizontal vector from the scene toward the camera
uniform vec2 u_keyDir;     // horizontal direction light comes FROM
uniform float u_time;

in vec2 v_local;
flat in ivec2 v_sliceOrigin;
flat in ivec2 v_size;
flat in int v_palRow;
flat in int v_pickId;
flat in int v_flags;
flat in int v_sub;
flat in float v_yaw;

out vec4 o_color;

void consider(int bits, int mask, vec2 n, inout float best, inout vec2 bn) {
  if ((bits & mask) != 0) {
    float d = dot(n, u_camToward);
    if (d > best) { best = d; bn = n; }
  }
}

void main() {
  ivec2 lc = clamp(ivec2(floor(v_local)), ivec2(0), v_size - 1);
  vec4 t = texelFetch(u_atlas, v_sliceOrigin + lc, 0);
  if (t.a < 0.5) discard;

  if (u_pickMode == 1) {
    o_color = vec4(float(v_pickId & 255) / 255.0, float((v_pickId >> 8) & 255) / 255.0, float((v_pickId >> 16) & 255) / 255.0, 1.0);
    return;
  }

  int idx = int(t.r * 255.0 + 0.5);
  int bits = int(t.g * 255.0 + 0.5);
  vec4 pal = texelFetch(u_palette, ivec2(idx, v_palRow), 0);
  vec3 base = pal.rgb;

  float light;
  bool isTop = (bits & 1) != 0 && v_sub == u_sub - 1;
  if (isTop) {
    // Overhead fluorescent key light; crevices darker.
    light = 1.0 - t.b * 0.32;
  } else {
    float cs = cos(v_yaw);
    float sn = sin(v_yaw);
    vec2 ax = vec2(cs, sn);
    vec2 ay = vec2(-sn, cs);
    float best = -2.0;
    vec2 bn = vec2(0.0);
    consider(bits, 2, ax, best, bn);
    consider(bits, 4, -ax, best, bn);
    consider(bits, 8, ay, best, bn);
    consider(bits, 16, -ay, best, bn);
    light = best < -1.5 ? 0.55 : 0.70 + 0.14 * dot(bn, u_keyDir);
  }

  vec3 col = base * light;
  if (pal.a < 0.99) {
    // Emissive (screens, LEDs, alerts): ignore ambient darkening.
    col = base * max(light, 0.95);
  } else {
    col *= u_ambient;
  }
  if ((v_flags & 1) != 0) col = mix(col, vec3(1.0, 0.94, 0.62), 0.28);
  if ((v_flags & 2) != 0) col = mix(col, vec3(0.55, 1.0, 0.72), 0.30 + 0.10 * sin(u_time * 6.0));
  o_color = vec4(col, 1.0);
}
`;

/** Soft-ish blob shadows, quantized into steps to stay pixel-art. */
export const SHADOW_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 a_shadow; // x, y, rx, ry
layout(location = 1) in float a_alpha;
layout(location = 9) in float a_vid;
uniform mat4 u_viewProj;
out vec2 v_uv;
out float v_alpha;
void main() {
  int corner = int(a_vid + 0.5);
  vec2 c = vec2(
    (corner == 1 || corner == 2 || corner == 4) ? 1.0 : -1.0,
    (corner == 2 || corner == 4 || corner == 5) ? 1.0 : -1.0);
  v_uv = c;
  v_alpha = a_alpha;
  gl_Position = u_viewProj * vec4(a_shadow.xy + c * a_shadow.zw, 0.05, 1.0);
}
`;

export const SHADOW_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
in float v_alpha;
out vec4 o_color;
void main() {
  float r = dot(v_uv, v_uv);
  if (r > 1.0) discard;
  float a = r < 0.45 ? 1.0 : (r < 0.8 ? 0.6 : 0.3);
  o_color = vec4(0.06, 0.07, 0.09, a * v_alpha);
}
`;

/** Integer upscale to the canvas plus a depth-edge outline (TECH §3.3). */
export const BLIT_VS = /* glsl */ `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

export const BLIT_FS = /* glsl */ `#version 300 es
precision highp float;
uniform highp sampler2D u_color;
uniform highp sampler2D u_depth;
uniform float u_scale;
uniform int u_outline;
uniform float u_edge;
uniform ivec2 u_offset;
out vec4 o_color;
void main() {
  ivec2 p = ivec2(floor((gl_FragCoord.xy - vec2(u_offset)) / u_scale));
  ivec2 size = textureSize(u_color, 0);
  p = clamp(p, ivec2(0), size - 1);
  vec3 c = texelFetch(u_color, p, 0).rgb;
  if (u_outline == 1) {
    float d = texelFetch(u_depth, p, 0).r;
    float n = min(
      min(texelFetch(u_depth, clamp(p + ivec2(1, 0), ivec2(0), size - 1), 0).r,
          texelFetch(u_depth, clamp(p - ivec2(1, 0), ivec2(0), size - 1), 0).r),
      min(texelFetch(u_depth, clamp(p + ivec2(0, 1), ivec2(0), size - 1), 0).r,
          texelFetch(u_depth, clamp(p - ivec2(0, 1), ivec2(0), size - 1), 0).r));
    if (d - n > u_edge) c *= 0.62;
  }
  o_color = vec4(c, 1.0);
}
`;
