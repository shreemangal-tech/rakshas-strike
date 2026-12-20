// Reality Strike V14 — Zero-dependency Selective HDR Bloom Post-Processing Pipeline
// WebGL2 4x MSAA + HalfFloat HDR with automatic WebGL1 UnsignedByte fallback,
// exposure-synced ACES Filmic tone mapping, and safe WebGL state restoration.
import * as T from './vendor/three.module.js';

const QUAD_VERT = `
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export class SelectiveBloomPipeline {
  constructor(renderer, width = 800, height = 600, opts = {}) {
    this.renderer = renderer;
    this.strength = opts.strength ?? 0.65;
    this.threshold = opts.threshold ?? 0.76;
    this.blurDivisor = Math.max(2, opts.blurDivisor ?? 2);
    this.enabled = true;

    const isWebGL2 = !!renderer?.capabilities?.isWebGL2;
    const hasHalfFloat = isWebGL2 || !!renderer?.extensions?.has?.('EXT_color_buffer_half_float');
    this.isHDR = hasHalfFloat;
    this.samples = isWebGL2 ? (opts.samples ?? 4) : 0;

    const rtOpts = {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      type: hasHalfFloat ? T.HalfFloatType : T.UnsignedByteType
    };
    const sceneOpts = this.samples > 0 ? { ...rtOpts, samples: this.samples } : rtOpts;

    this.sceneRT = new T.WebGLRenderTarget(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)), sceneOpts);
    this.blurW = Math.max(1, Math.floor(width / this.blurDivisor));
    this.blurH = Math.max(1, Math.floor(height / this.blurDivisor));
    this.rtA = new T.WebGLRenderTarget(this.blurW, this.blurH, rtOpts);
    this.rtB = new T.WebGLRenderTarget(this.blurW, this.blurH, rtOpts);

    this.orthoCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new T.PlaneGeometry(2, 2);

    this.brightMat = new T.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uThreshold: { value: this.threshold }
      },
      vertexShader: QUAD_VERT,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uThreshold;
        varying vec2 vUv;
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
          float soft = smoothstep(uThreshold, uThreshold + 0.35, luma);
          gl_FragColor = vec4(c.rgb * soft, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    });

    this.blurMat = new T.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uDir: { value: new T.Vector2(1 / this.blurW, 0) }
      },
      vertexShader: QUAD_VERT,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uDir;
        varying vec2 vUv;
        void main(){
          vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
          sum += texture2D(tDiffuse, vUv + uDir * 1.384615).rgb * 0.316216;
          sum += texture2D(tDiffuse, vUv - uDir * 1.384615).rgb * 0.316216;
          sum += texture2D(tDiffuse, vUv + uDir * 3.230769).rgb * 0.070270;
          sum += texture2D(tDiffuse, vUv - uDir * 3.230769).rgb * 0.070270;
          gl_FragColor = vec4(sum, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    });

    this.compositeMat = new T.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        tBloom: { value: this.rtA.texture },
        uStrength: { value: this.strength },
        uExposure: { value: renderer?.toneMappingExposure ?? 1.18 }
      },
      vertexShader: QUAD_VERT,
      fragmentShader: `
        uniform sampler2D tScene;
        uniform sampler2D tBloom;
        uniform float uStrength;
        uniform float uExposure;
        varying vec2 vUv;
        vec3 aces(vec3 x){
          const float a = 2.51;
          const float b = 0.03;
          const float c = 2.43;
          const float d = 0.59;
          const float e = 0.14;
          return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
        }
        void main(){
          vec3 base = texture2D(tScene, vUv).rgb;
          vec3 bloom = texture2D(tBloom, vUv).rgb;
          vec3 hdr = (base + bloom * uStrength) * uExposure;
          vec3 mapped = aces(hdr);
          gl_FragColor = vec4(pow(mapped, vec3(1.0 / 2.2)), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    });

    this.quad = new T.Mesh(this.quadGeo, this.brightMat);
    this.fsScene = new T.Scene();
    this.fsScene.add(this.quad);
  }

  resize(width, height) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.sceneRT.setSize(w, h);
    this.blurW = Math.max(1, Math.floor(w / this.blurDivisor));
    this.blurH = Math.max(1, Math.floor(h / this.blurDivisor));
    this.rtA.setSize(this.blurW, this.blurH);
    this.rtB.setSize(this.blurW, this.blurH);
  }

  render(scene, camera) {
    const r = this.renderer;
    if (!this.enabled || !r) {
      r?.render(scene, camera);
      return;
    }
    const prevRT = r.getRenderTarget?.() ?? null;
    const prevTM = r.toneMapping;
    const prevAutoClear = r.autoClear;
    r.toneMapping = T.NoToneMapping;
    r.autoClear = true;

    try {
      // 1. Render main HDR scene into sceneRT
      r.setRenderTarget(this.sceneRT);
      r.clear();
      r.render(scene, camera);

      // 2. Bright-pass extraction into rtA
      this.quad.material = this.brightMat;
      this.brightMat.uniforms.tDiffuse.value = this.sceneRT.texture;
      this.brightMat.uniforms.uThreshold.value = this.threshold;
      r.setRenderTarget(this.rtA);
      r.render(this.fsScene, this.orthoCam);

      // 3. Two separable Gaussian blur passes (Horizontal -> rtB, Vertical -> rtA)
      this.quad.material = this.blurMat;
      for (let pass = 0; pass < 2; pass++) {
        const spread = pass === 0 ? 1.0 : 2.1;
        this.blurMat.uniforms.tDiffuse.value = this.rtA.texture;
        this.blurMat.uniforms.uDir.value.set(spread / this.blurW, 0);
        r.setRenderTarget(this.rtB);
        r.render(this.fsScene, this.orthoCam);

        this.blurMat.uniforms.tDiffuse.value = this.rtB.texture;
        this.blurMat.uniforms.uDir.value.set(0, spread / this.blurH);
        r.setRenderTarget(this.rtA);
        r.render(this.fsScene, this.orthoCam);
      }

      // 4. Composite HDR bloom + exposure-synced ACES tone-mapping onto screen
      this.quad.material = this.compositeMat;
      this.compositeMat.uniforms.tScene.value = this.sceneRT.texture;
      this.compositeMat.uniforms.tBloom.value = this.rtA.texture;
      this.compositeMat.uniforms.uStrength.value = this.strength;
      this.compositeMat.uniforms.uExposure.value = r.toneMappingExposure ?? 1.18;
      r.setRenderTarget(prevRT);
      r.render(this.fsScene, this.orthoCam);
    } finally {
      r.setRenderTarget(prevRT);
      r.toneMapping = prevTM;
      r.autoClear = prevAutoClear;
    }
  }

  dispose() {
    this.sceneRT.dispose();
    this.rtA.dispose();
    this.rtB.dispose();
    this.quadGeo.dispose();
    this.brightMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
  }
}
