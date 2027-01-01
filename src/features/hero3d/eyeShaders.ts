/**
 * Custom GLSL shaders for OptiAI's procedural 3D Human Eye & Volumetric Light Rays.
 * Zero external textures or .glb assets — 100% deterministic GPU shaders.
 */

export const IRIS_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const IRIS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPupilRadius;
  uniform vec3 uOuterColor;
  uniform vec3 uInnerColor;
  uniform vec3 uAccentColor;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    if (r > 1.0) discard;

    float angle = atan(centered.y, centered.x);

    // Multi-frequency radial stromal fibers
    float fiberA = noise(vec2(angle * 16.0, r * 7.5 - uTime * 0.04));
    float fiberB = noise(vec2(angle * 34.0 + 3.1, r * 14.0));
    float fiberC = sin(angle * 52.0 + fiberA * 3.8) * 0.5 + 0.5;
    float crypts = smoothstep(0.28, 0.85, fiberA * 0.55 + fiberB * 0.45);

    // Collarette ring near mid-inner iris
    float collarettePos = uPupilRadius + 0.16;
    float collarette = exp(-pow((r - collarettePos) * 7.5, 2.0));

    // Limbal dark ring at outer edge
    float limbus = smoothstep(0.76, 1.0, r);

    // Subtle caustic glint rotation
    float caustic = pow(max(0.0, sin(angle * 2.0 - uTime * 0.45 + r * 3.0)), 6.0) * 0.18;

    // Color layering: sapphire outer -> cyan mid -> gold/amber collarette
    vec3 col = mix(uInnerColor, uOuterColor, smoothstep(uPupilRadius, 0.92, r));
    col = mix(col, col * 1.48 + uAccentColor * 0.25, crypts * 0.58 + fiberC * 0.16);
    col = mix(col, uAccentColor * 1.15, collarette * 0.45);
    col += vec3(0.45, 0.88, 1.0) * caustic * (1.0 - limbus);
    col *= (1.0 - limbus * 0.78);

    // Soft pupil edge shading + obsidian center
    float pupilEdge = smoothstep(uPupilRadius - 0.025, uPupilRadius + 0.035, r);
    vec3 pupilColor = vec3(0.015, 0.022, 0.045);

    // Faint corneal micro-reflection inside pupil
    float glintA = smoothstep(0.14, 0.02, length(centered - vec2(-0.22, 0.24)));
    float glintB = smoothstep(0.08, 0.01, length(centered - vec2(0.18, -0.20)));
    vec3 finalCol = mix(pupilColor, col, pupilEdge);
    finalCol += vec3(0.85, 0.96, 1.0) * (glintA * 0.35 + glintB * 0.14);

    // Subtle rim lighting
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float ndv = max(dot(N, V), 0.0);
    finalCol += uInnerColor * pow(1.0 - ndv, 3.0) * 0.22;

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export const CORNEA_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const CORNEA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uRimColor;
  uniform vec3 uSecondaryRim;

  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float ndv = max(dot(N, V), 0.0);

    // Physical Fresnel rim reflection
    float fresnel = pow(1.0 - ndv, 2.8);

    // Dual studio softbox specular reflections
    vec3 L1 = normalize(vec3(-0.6, 0.72, 0.85));
    vec3 H1 = normalize(L1 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 86.0);

    vec3 L2 = normalize(vec3(0.75, -0.35, 0.65));
    vec3 H2 = normalize(L2 + V);
    float spec2 = pow(max(dot(N, H2), 0.0), 42.0);

    // Subtle chromatic dispersion across Fresnel curve
    float shift = 0.5 + 0.5 * sin(uTime * 0.6 + N.y * 2.5);
    vec3 rimCol = mix(uRimColor, uSecondaryRim, shift * 0.42);

    vec3 color = rimCol * fresnel * 0.95;
    color += vec3(0.95, 0.99, 1.0) * spec1 * 1.15;
    color += uSecondaryRim * spec2 * 0.45;

    float alpha = clamp(fresnel * 0.58 + spec1 * 0.75 + spec2 * 0.25 + 0.04, 0.0, 0.88);
    gl_FragColor = vec4(color, alpha);
  }
`;

export const RAY_BEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const RAY_BEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uSpeed;

  varying vec2 vUv;

  void main() {
    // Traveling micro-photon pulse wave along the beam length (vUv.x)
    float pulse = 0.68 + 0.32 * sin(vUv.x * 26.0 - uTime * uSpeed);
    float spark = pow(max(0.0, sin(vUv.x * 11.0 - uTime * (uSpeed * 0.72))), 14.0) * 0.55;
    float edgeFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
    float alpha = clamp((pulse + spark) * edgeFade * uOpacity, 0.0, 1.0);
    gl_FragColor = vec4(uColor * (1.1 + spark), alpha);
  }
`;
