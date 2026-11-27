/** Matériaux à shader partagés : particules de thermiques, rivières, murailles. */
import { AdditiveBlending, Color, DoubleSide, NormalBlending, ShaderMaterial } from 'three';

export function thermalMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uColor: { value: new Color(0xffd27a) }, uScale: { value: 300 } },
    vertexShader: `
      attribute vec4 aCenter; attribute vec4 aParam; uniform float uTime; uniform float uScale; varying float vA;
      void main(){
        float h = aCenter.w; float speed = aParam.x; float phase = aParam.y; float rad = aParam.z; float act = aParam.w;
        float y = mod(phase * h + uTime * speed, h);
        float ang = phase * 40.0 + uTime * (0.6 + speed * 0.05) + y * 0.04;
        vec3 p = vec3(aCenter.x + cos(ang) * rad, y + 2.0, aCenter.z + sin(ang) * rad);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float fade = smoothstep(0.0, 0.12, y / h) * (1.0 - smoothstep(0.75, 1.0, y / h));
        vA = fade * act;
        gl_PointSize = act * uScale * (0.6 + phase * 0.8) / -mv.z;
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c, c); if (d > 0.25) discard; gl_FragColor = vec4(uColor, (1.0 - d * 4.0) * vA * 0.8); }`,
  });
}

export function riverMaterial(color: number): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 }, uColor: { value: new Color(color) }, uOn: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime, uOn; uniform vec3 uColor; varying vec2 vUv;
      void main(){
        float stripe = pow(0.5 + 0.5 * sin(vUv.x * 160.0 - uTime * 7.0 + sin(vUv.y * 6.283 * 3.0) * 1.5), 6.0);
        float wisp = pow(0.5 + 0.5 * sin(vUv.y * 6.283 * 2.0 + vUv.x * 40.0 - uTime * 2.0), 3.0);
        float ends = smoothstep(0.0, 0.04, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
        gl_FragColor = vec4(uColor, (stripe * 0.55 + wisp * 0.12) * ends * uOn);
      }`,
  });
}

export function wallMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: NormalBlending, side: DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 }, uColor: { value: new Color(0xffffff) }, uShade: { value: new Color(0x888899) } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor, uShade; varying vec2 vUv; varying vec3 vW;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
      void main(){
        vec2 p = vec2(vUv.x * 48.0 + uTime * 0.06, vUv.y * 2.2);
        float n = noise(p + vec2(0.0, uTime * 0.01)) * 0.55 + noise(p * 2.1 + vec2(uTime * 0.09, 0.0)) * 0.3 + noise(p * 4.3) * 0.15;
        float swirl = smoothstep(0.25, 0.85, n);
        float vert = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        vec3 col = mix(uShade, uColor, 0.35 + swirl * 0.65);
        gl_FragColor = vec4(col, (0.12 + swirl * 0.28) * vert);
      }`,
  });
}
