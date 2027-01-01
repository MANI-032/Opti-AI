/**
 * Custom GLSL shaders for OptiAI Phase 11 — Astra Optical Astrolabe Sculpture.
 * - Refractive crystal-glass ocular core with chromatic dispersion, sapphire/pearl
 *   Fresnel rim glow, and animated liquid-light internal caustics.
 * - Thin volumetric starlight focus beams with traveling photon waves.
 */

export const ASTRA_CRYSTAL_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const ASTRA_CRYSTAL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uGoldColor;
  uniform float uDispersion;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float ndv = clamp(dot(N, V), 0.0, 1.0);

    // Physical Fresnel rim curves (separate R/G/B slightly for prism dispersion)
    float fresR = pow(1.0 - ndv, 2.35 - uDispersion * 0.25);
    float fresG = pow(1.0 - ndv, 2.75);
    float fresB = pow(1.0 - ndv, 3.25 + uDispersion * 0.35);

    // Internal liquid-light caustic waves
    float waveA = sin(vLocalPos.x * 2.8 + uTime * 0.9) * cos(vLocalPos.y * 2.6 - uTime * 0.7);
    float waveB = sin(vLocalPos.z * 3.1 - uTime * 1.15 + vLocalPos.x * 1.6);
    float caustic = pow(clamp(waveA * 0.5 + waveB * 0.5 + 0.5, 0.0, 1.0), 3.6);

    // Dual luxury studio softbox specular reflections
    vec3 L1 = normalize(vec3(-0.65, 0.78, 0.92));
    vec3 H1 = normalize(L1 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 110.0);

    vec3 L2 = normalize(vec3(0.78, -0.32, 0.7));
    vec3 H2 = normalize(L2 + V);
    float spec2 = pow(max(dot(N, H2), 0.0), 48.0);

    // Chromatic rim blend: pearl/cyan -> indigo -> champagne titanium edge
    vec3 col = vec3(0.0);
    col.r += fresR * mix(uGoldColor.r, uSecondaryColor.r, 0.45) * 0.85;
    col.g += fresG * mix(uPrimaryColor.g, vec3(0.95).g, 0.35) * 0.95;
    col.b += fresB * mix(uPrimaryColor.b, uSecondaryColor.b, 0.5) * 1.15;

    // Deep sapphire interior depth + caustic shimmer
    vec3 interior = mix(vec3(0.02, 0.04, 0.11), uPrimaryColor * 0.32, (1.0 - ndv) * 0.65);
    col += interior + mix(uPrimaryColor, uGoldColor, 0.35) * caustic * 0.34;

    // Crisp specular highlights
    col += vec3(0.98, 0.99, 1.0) * spec1 * 1.45;
    col += uGoldColor * spec2 * 0.42;

    float alpha = clamp(0.18 + fresG * 0.62 + spec1 * 0.85 + caustic * 0.18, 0.0, 0.92);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const ASTRA_BEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ASTRA_BEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    float wave = 0.62 + 0.38 * sin(vUv.x * 24.0 - uTime * 3.8);
    float glint = pow(max(0.0, sin(vUv.x * 9.0 - uTime * 2.5)), 16.0) * 0.65;
    float fade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
    float alpha = clamp((wave + glint) * fade * uOpacity, 0.0, 1.0);
    gl_FragColor = vec4(uColor * (1.12 + glint), alpha);
  }
`;
