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
flat out int v_layer;
flat out float v_bevel;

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
  v_layer = layer;
  // Single-layer models (floor tiles, markers) tile edge to edge: bevelling them draws a grid.
  v_bevel = a_size.z > 1.5 ? 0.07 : 0.0;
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
flat in int v_layer;
flat in float v_bevel;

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

  // Face normals of this instance in world space (models only ever yaw).
  float cs = cos(v_yaw);
  float sn = sin(v_yaw);
  vec2 ax = vec2(cs, sn);
  vec2 ay = vec2(-sn, cs);
  float light;
  bool isTop = (bits & 1) != 0 && v_sub == u_sub - 1;
  if (isTop) {
    // Overhead fluorescent key light; crevices darker.
    light = 1.0 - t.b * 0.34;
    // Bevel: a top texel on an edge catches the key light, or loses it on the far edge.
    float rim = 0.0;
    if ((bits & 2) != 0) rim += dot(ax, u_keyDir);
    if ((bits & 4) != 0) rim -= dot(ax, u_keyDir);
    if ((bits & 8) != 0) rim += dot(ay, u_keyDir);
    if ((bits & 16) != 0) rim -= dot(ay, u_keyDir);
    light += clamp(rim, -1.0, 1.0) * v_bevel;
  } else {
    float best = -2.0;
    vec2 bn = vec2(0.0);
    consider(bits, 2, ax, best, bn);
    consider(bits, 4, -ax, best, bn);
    consider(bits, 8, ay, best, bn);
    consider(bits, 16, -ay, best, bn);
    light = best < -1.5 ? 0.52 : 0.71 + 0.17 * dot(bn, u_keyDir);
    // Things get darker toward whatever they stand on: a cheap contact occlusion.
    light *= 0.84 + 0.16 * min(1.0, float(v_layer + 1) / 4.0);
  }

  // Warm where the light lands, cool in the shade: the hue shift does more than the value shift.
  vec3 tint = mix(vec3(0.88, 0.93, 1.06), vec3(1.035, 1.0, 0.935), smoothstep(0.55, 0.95, light));
  vec3 col = base * light * tint;
  if (pal.a < 0.99) {
    // Emissive (screens, LEDs, alerts): ignore shading and ambient darkening.
    col = base * max(light, 0.95);
  } else {
    col *= u_ambient;
  }
  if ((v_flags & 1) != 0) col = mix(col, vec3(1.0, 0.94, 0.62), 0.28);
  if ((v_flags & 2) != 0) col = mix(col, vec3(0.55, 1.0, 0.72), 0.30 + 0.10 * sin(u_time * 6.0));
  o_color = vec4(col, 1.0);
}
`;

/**
 * Projected hard shadows. Each caster is a yawed box (footprint × height span); its shadow on
 * the floor is the box swept along the light: the footprint at both ends plus its four edges
 * swept between them, six quads. The pass writes a MASK into the colour target's alpha
 * (0 = in shadow) with the depth test on, so overlapping shadows never darken twice and
 * anything standing on the floor hides them. The blit applies the tint.
 */
export const SHADOW_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 a_box;   // centre x, y, half-width, half-depth
layout(location = 1) in vec3 a_span;  // yaw, z0, z1
layout(location = 9) in float a_vid;
uniform mat4 u_viewProj;
uniform vec2 u_shift;                 // floor offset per voxel of height (away from the light)
out vec2 v_world;
void main() {
  int vid = int(a_vid + 0.5);
  int quad = vid / 6;
  int corner = vid - quad * 6;
  // Quad corner 0..3, going round.
  int k = corner == 0 || corner == 3 ? 0 : corner == 1 ? 1 : corner == 5 ? 3 : 2; // two triangles: 0 1 2, 0 2 3
  float cs = cos(a_span.x);
  float sn = sin(a_span.x);
  vec2 s0 = u_shift * a_span.y;
  vec2 s1 = u_shift * a_span.z;
  vec2 local;
  vec2 shift;
  if (quad < 2) {
    local = vec2((k == 1 || k == 2) ? 1.0 : -1.0, (k >= 2) ? 1.0 : -1.0);
    shift = quad == 0 ? s0 : s1;
  } else {
    int e = quad - 2;
    int c = (k == 1 || k == 2) ? (e + 1) % 4 : e;
    local = vec2((c == 1 || c == 2) ? 1.0 : -1.0, (c >= 2) ? 1.0 : -1.0);
    shift = (k >= 2) ? s1 : s0;
  }
  vec2 rel = local * a_box.zw;
  vec2 w = a_box.xy + vec2(rel.x * cs - rel.y * sn, rel.x * sn + rel.y * cs) + shift;
  v_world = w;
  gl_Position = u_viewProj * vec4(w, 0.05, 1.0);
}
`;

export const SHADOW_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 u_bounds; // min x, min y, max x, max y of the floor plate
in vec2 v_world;
out vec4 o_color;
void main() {
  if (v_world.x < u_bounds.x || v_world.y < u_bounds.y || v_world.x > u_bounds.z || v_world.y > u_bounds.w) discard;
  o_color = vec4(0.0);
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
uniform vec2 u_bgOrigin;  // world xy (voxels) under target pixel (0, 0), on the ground below the slab
uniform vec2 u_bgDx;      // world xy per target pixel to the right
uniform vec2 u_bgDy;      // world xy per target pixel up
uniform vec2 u_bgCentre;  // middle of the building
uniform float u_bgDot;    // half-size of a grid dot, in voxels
uniform vec3 u_ambient;
out vec4 o_color;
void main() {
  ivec2 p = ivec2(floor((gl_FragCoord.xy - vec2(u_offset)) / u_scale));
  ivec2 size = textureSize(u_color, 0);
  p = clamp(p, ivec2(0), size - 1);
  vec4 px = texelFetch(u_color, p, 0);
  vec3 c = px.rgb;
  float d = texelFetch(u_depth, p, 0).r;
  if (d >= 1.0) {
    // Nothing drawn here: the drafting table the office model sits on. A pool of light under
    // the building, and a dot every metre so panning and rotating have something to move against.
    vec2 w = u_bgOrigin + u_bgDx * (float(p.x) + 0.5) + u_bgDy * (float(p.y) + 0.5);
    float r = length((w - u_bgCentre) / vec2(420.0, 360.0));
    c = mix(vec3(0.205, 0.225, 0.262), vec3(0.098, 0.106, 0.125), smoothstep(0.35, 1.5, r));
    vec2 cell = abs(fract(w / 16.0 + 0.5) - 0.5) * 16.0;
    if (max(cell.x, cell.y) < u_bgDot) c *= 1.32;
    vec2 major = abs(fract(w / 64.0 + 0.5) - 0.5) * 64.0;
    if (max(major.x, major.y) < u_bgDot * 2.0 && min(major.x, major.y) < u_bgDot) c *= 1.25;
    c *= u_ambient;
  } else if (px.a < 0.5) {
    // Shadow mask from the shadow pass: cool, never black.
    c *= vec3(0.70, 0.73, 0.84);
  }
  if (u_outline == 1) {
    float n = min(
      min(texelFetch(u_depth, clamp(p + ivec2(1, 0), ivec2(0), size - 1), 0).r,
          texelFetch(u_depth, clamp(p - ivec2(1, 0), ivec2(0), size - 1), 0).r),
      min(texelFetch(u_depth, clamp(p + ivec2(0, 1), ivec2(0), size - 1), 0).r,
          texelFetch(u_depth, clamp(p - ivec2(0, 1), ivec2(0), size - 1), 0).r));
    if (d - n > u_edge) c *= vec3(0.50, 0.52, 0.60);
  }
  o_color = vec4(c, 1.0);
}
`;
