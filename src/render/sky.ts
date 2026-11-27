/** Dôme céleste peint : dégradé, halo du soleil, étoiles et aurore la nuit. */
import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

export class Sky {
  readonly mesh: Mesh;
  readonly sunDir = new Vector3(0.4, 0.2, -0.8).normalize();
  private mat: ShaderMaterial;

  constructor() {
    this.mat = new ShaderMaterial({
      side: BackSide, depthWrite: false, fog: false,
      uniforms: {
        uZenith: { value: new Color() }, uHorizon: { value: new Color() }, uSun: { value: new Color() },
        uSunDir: { value: this.sunDir }, uNight: { value: 0 }, uTime: { value: 0 },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
      fragmentShader: `
        uniform vec3 uZenith, uHorizon, uSun, uSunDir; uniform float uNight, uTime; varying vec3 vDir;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float t = clamp(d.y * 1.6 + 0.08, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(t, 0.7));
          float s = max(dot(d, uSunDir), 0.0);
          col += uSun * (pow(s, 600.0) * 2.5 + pow(s, 12.0) * 0.35 + pow(s, 3.0) * 0.12);
          // Étoiles
          if (uNight > 0.01 && d.y > 0.0) {
            vec3 c = floor(d * 260.0);
            float st = step(0.9965, h(c)) * (0.6 + 0.4 * sin(uTime * 2.0 + h(c + 1.0) * 40.0));
            col += vec3(st) * uNight * smoothstep(0.0, 0.3, d.y);
            // Aurore douce
            float a = sin(d.x * 6.0 + uTime * 0.05) * 0.5 + 0.5;
            float band = smoothstep(0.15, 0.45, d.y) * smoothstep(0.85, 0.45, d.y) * a;
            col += vec3(0.25, 0.9, 0.75) * band * 0.18 * uNight;
          }
          // Grain de peinture
          col += (h(floor(d * 900.0)) - 0.5) * 0.012;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.mesh = new Mesh(new SphereGeometry(9000, 32, 16), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }

  update(zenith: Color, horizon: Color, sun: Color, sunHeight: number, t: number, cx: number, cy: number, cz: number): void {
    const u = this.mat.uniforms;
    (u.uZenith.value as Color).copy(zenith);
    (u.uHorizon.value as Color).copy(horizon);
    (u.uSun.value as Color).copy(sun);
    const el = Math.max(-0.15, sunHeight) * 1.2;
    this.sunDir.set(Math.cos(el) * 0.45, Math.sin(el), -Math.cos(el) * 0.89).normalize();
    u.uNight.value = Math.min(1, Math.max(0, -sunHeight * 6 + 0.3));
    u.uTime.value = t;
    this.mesh.position.set(cx, cy, cz);
  }

  get night(): number { return this.mat.uniforms.uNight.value as number; }
}
