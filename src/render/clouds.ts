/** Mer de nuages : un grand plan qui suit la caméra, ombré en peinture (fbm animé). */
import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';

export class CloudSea {
  readonly mesh: Mesh;
  private mat: ShaderMaterial;

  constructor() {
    this.mat = new ShaderMaterial({
      transparent: false, fog: false,
      uniforms: {
        uLight: { value: new Color() }, uShade: { value: new Color() }, uFog: { value: new Color() },
        uSunDir: { value: new Vector3() }, uTime: { value: 0 }, uCam: { value: new Vector3() },
      },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform vec3 uLight, uShade, uFog, uSunDir, uCam; uniform float uTime; varying vec3 vW;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
        float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += noise(p) * a; p = p * 2.03 + 7.1; a *= 0.5; } return s; }
        void main(){
          vec2 p = vW.xz * 0.0045 + vec2(uTime * 0.004, uTime * 0.002);
          float n = fbm(p);
          float n2 = fbm(p * 2.7 - vec2(uTime * 0.006, 0.0));
          float puff = smoothstep(0.35, 0.8, n * 0.7 + n2 * 0.45);
          // Éclairage pseudo-volumique : gradient du bruit vers le soleil.
          float lit = clamp(0.55 + (fbm(p + uSunDir.xz * 0.04) - n) * 6.0, 0.0, 1.0);
          vec3 col = mix(uShade, uLight, clamp(puff * 0.6 + lit * 0.6, 0.0, 1.0));
          col = mix(col, uLight * 1.05, pow(puff, 3.0) * 0.4);
          float dist = length(vW.xz - uCam.xz);
          float fogK = smoothstep(800.0, 5200.0, dist);
          col = mix(col, uFog, fogK);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const geo = new PlaneGeometry(14000, 14000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new Mesh(geo, this.mat);
    this.mesh.position.y = -4;
    this.mesh.frustumCulled = false;
  }

  update(light: Color, shade: Color, fog: Color, sunDir: Vector3, t: number, cam: Vector3): void {
    const u = this.mat.uniforms;
    (u.uLight.value as Color).copy(light);
    (u.uShade.value as Color).copy(shade);
    (u.uFog.value as Color).copy(fog);
    (u.uSunDir.value as Vector3).copy(sunDir);
    (u.uCam.value as Vector3).copy(cam);
    u.uTime.value = t;
    this.mesh.position.x = cam.x;
    this.mesh.position.z = cam.z;
  }
}
