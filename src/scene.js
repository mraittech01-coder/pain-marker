import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const MAX = 40; // pain points the shader can draw
export const STAGE = '#1d5a5e';
const VIEWS = { front: 0, left: Math.PI / 2, back: Math.PI, right: -Math.PI / 2 };

export function createScene(canvas, body, { onTap, onFrame }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STAGE);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.5, 200);
  scene.add(new THREE.HemisphereLight('#ffffff', '#7d8f8e', 1.7));
  const key = new THREE.DirectionalLight('#fff6ea', 2.1);
  key.position.set(-6, 9, 10);
  const rim = new THREE.DirectionalLight('#d8f3f2', 0.8);
  rim.position.set(8, 3, -4);
  const rig = new THREE.Group().add(key, key.target, rim, rim.target); // lights follow the camera, so no side is dark
  scene.add(rig);

  // One vertex set; groups give skin and eyes their own material.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(body.rest.length), 3));
  geometry.setAttribute('rest', new THREE.BufferAttribute(body.rest, 3));
  geometry.setIndex(new THREE.BufferAttribute(body.index, 1));
  const eye = (side) => {
    const [from, count] = body.ranges[side];
    const c = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = from; i < from + count; i++) c.add(v.fromArray(body.rest, body.index[i] * 3));
    return c.divideScalar(count);
  };
  const uniforms = {
    spots: { value: Array.from({ length: MAX }, () => new THREE.Vector4(0, 999, 0, 0.1)) },
    spotNormals: { value: Array.from({ length: MAX }, () => new THREE.Vector3(0, 0, 1)) },
    spotCount: { value: 0 },
    selected: { value: -1 },
    top: { value: 0 },
    eyes: { value: [eye('eyeL'), eye('eyeR')] },
  };
  const skin = (isEye) => {
    const m = new THREE.MeshStandardMaterial({ color: isEye ? '#f4f1ec' : '#d9b49b', roughness: isEye ? 0.25 : 0.72 });
    m.customProgramCacheKey = () => (isEye ? 'eye' : 'skin');
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 rest;\nvarying vec3 vRest;\nvarying vec3 vAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest;\nvAt = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vRest;
          varying vec3 vAt;
          uniform vec4 spots[${MAX}];
          uniform vec3 spotNormals[${MAX}];
          uniform int spotCount;
          uniform int selected;
          uniform float top;
          uniform vec3 eyes[2];
          float edge(float d) { float w = fwidth(d); return smoothstep(-w, w, d); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float ax = abs(vRest.x);
          ${isEye ? `
          vec3 c = vRest.x > 0.0 ? eyes[0] : eyes[1];
          float r = vRest.z > c.z ? length(vRest.xy - c.xy - vec2(0.0, -0.01)) : 1.0;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.08, 0.05), 1.0 - edge(r - 0.062));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.01), 1.0 - edge(r - 0.028));` : `
          // painted clothing: fitted shorts, and a fitted top
          float shorts = min(min(vRest.y + 1.9, 1.05 - vRest.y), 2.6 - ax);
          float neckline = 5.8 - 0.5 * exp(-pow(ax / 0.6, 2.0)) - vRest.y;
          float armhole = 1.5 + 0.35 * abs(vRest.y - 5.0) - ax;
          float vest = min(min(vRest.y - 1.0, neckline), armhole);
          float cloth = max(edge(shorts), top * edge(vest));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.65, 0.68), cloth);
          diffuseColor.rgb *= 1.0 - 0.3 * edge(0.018 - abs(vRest.y - 1.05)) * step(ax, 2.6); // waistband
          float brow = smoothstep(-0.02, 0.02, 0.038 * (1.0 - 0.6 * smoothstep(0.3, 0.52, ax)) - abs(vRest.y - 7.5 - 0.22 * (ax - 0.1) + 0.45 * pow(ax - 0.1, 2.0)))
            * step(0.13, ax) * step(ax, 0.52) * step(0.8, vRest.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.09, 0.05), brow * 0.55);
          float lips = step(vRest.z, 9.0) * step(1.2, vRest.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.22, 0.18), lips * 0.4 * (1.0 - smoothstep(0.7, 1.0, length(vec2(ax / 0.25, (vRest.y - 6.62) / 0.14)))));`}
          vec3 rn = normalize(cross(dFdx(vAt), dFdy(vAt)));
          for (int i = 0; i < ${MAX}; i++) {
            if (i >= spotCount) break;
            if (dot(rn, spotNormals[i]) < -0.25) continue; // do not bleed on to the finger or leg next door
            float d = distance(vAt, spots[i].xyz) / spots[i].w;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.0, 0.015), 1.0 - smoothstep(0.72, 1.0, d));
            if (i == selected) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), edge(d - 1.12) * (1.0 - edge(d - 1.34)));
          }`);
    };
    return m;
  };
  const eyeFrom = body.ranges.eyeL[0];
  geometry.addGroup(0, eyeFrom, 0);
  geometry.addGroup(eyeFrom, body.index.length - eyeFrom, 1);
  const mesh = new THREE.Mesh(geometry, [skin(false), skin(true)]);
  scene.add(mesh);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.dampingFactor = 0.12;
  controls.screenSpacePanning = true;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.listenToKeyEvents(canvas); // arrow keys pan when the canvas has focus

  let height = 17.5, dirty = true, flight = null;
  const fit = () => {
    const h = Math.tan((camera.fov * Math.PI) / 360);
    return Math.max((height * 0.51) / (h * Math.max(0.55, 1 - (innerWidth <= 760 ? 132 : 176) / (canvas.clientHeight || 800))), // clear of the title and buttons
      (height * 0.31) / (h * camera.aspect));
  };
  const limit = () => {
    controls.minDistance = height * 0.16;
    controls.maxDistance = fit() * 1.25;
  };
  controls.addEventListener('change', () => {
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0, height);
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -height / 3, height / 3);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -height / 3, height / 3);
    dirty = true;
  });
  controls.addEventListener('start', () => (flight = null));

  const polar = (azimuth, tilt, distance, target) =>
    new THREE.Vector3().setFromSphericalCoords(distance, Math.PI / 2 - tilt, azimuth).add(target);
  const state = () => {
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    return { azimuth: s.theta, tilt: Math.PI / 2 - s.phi, distance: s.radius, target: controls.target.clone() };
  };
  const place = (s) => {
    controls.target.copy(s.target);
    camera.position.copy(polar(s.azimuth, s.tilt, s.distance, s.target));
    camera.lookAt(s.target);
    dirty = true;
  };
  function fly(change) {
    const from = flight?.to ?? state();
    const to = { ...from, ...change };
    const now = state();
    to.azimuth = now.azimuth + Math.atan2(Math.sin(to.azimuth - now.azimuth), Math.cos(to.azimuth - now.azimuth));
    to.distance = THREE.MathUtils.clamp(to.distance, controls.minDistance, controls.maxDistance);
    to.target.y = THREE.MathUtils.clamp(to.target.y, 0, height);
    if (!controls.enableDamping) return place(to);
    flight = { from: now, to, t0: performance.now() };
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    if (!w || !h) return;
    const ratio = camera.userData.fit ? state().distance / camera.userData.fit : 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    limit();
    camera.userData.fit = fit();
    if (camera.position.lengthSq()) place({ ...state(), distance: ratio * fit() });
    dirty = true;
  }
  new ResizeObserver(resize).observe(canvas.parentElement);

  const draw = () => {
    rig.quaternion.copy(camera.quaternion);
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop((now) => {
    if (flight) {
      const t = Math.min(1, (now - flight.t0) / 450), e = 1 - (1 - t) ** 3, { from, to } = flight;
      place({
        azimuth: from.azimuth + (to.azimuth - from.azimuth) * e,
        tilt: from.tilt + (to.tilt - from.tilt) * e,
        distance: from.distance + (to.distance - from.distance) * e,
        target: from.target.clone().lerp(to.target, e),
      });
      if (t === 1) flight = null;
    } else controls.update();
    if (!dirty) return;
    dirty = false;
    draw();
    onFrame();
  });

  // Tap = one pointer, little movement. Anything else is a camera gesture.
  const ray = new THREE.Raycaster();
  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    down = down || !e.isPrimary || e.button ? { cancelled: true, id: down?.id ?? e.pointerId } : { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  canvas.addEventListener('pointercancel', () => (down = null));
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== down?.id) return;
    const tap = !down.cancelled && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 9;
    down = null;
    if (!tap) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    const hit = ray.intersectObject(mesh)[0];
    if (!hit) return;
    const { a, b, c } = hit.face;
    const at = (attr, i) => new THREE.Vector3().fromBufferAttribute(geometry.attributes[attr], i);
    const w = new THREE.Triangle(at('position', a), at('position', b), at('position', c)).getBarycoord(hit.point, new THREE.Vector3());
    onTap({ face: hit.faceIndex, bary: w.toArray(), x: e.clientX - r.left, y: e.clientY - r.top });
  });

  const lerp3 = (attr, point) => {
    const v = new THREE.Vector3(), p = new THREE.Vector3();
    for (let j = 0; j < 3; j++) v.addScaledVector(p.fromBufferAttribute(geometry.attributes[attr], body.index[point.face * 3 + j]), point.bary[j]);
    return v;
  };
  // Red spot radius in decimetres: grows with intensity, smaller on the face, hands and feet.
  function spotRadius(point) {
    const rest = lerp3('rest', point);
    const small = rest.y > 6.2 || rest.y < -7.2 || Math.abs(rest.x) > 3.8;
    return ((small ? 0.1 : 0.24) + point.intensity * (small ? 0.007 : 0.016)) * (height / 17.5);
  }

  // Screen position of a point, and whether the body hides it from this camera.
  function project(point, cam = camera, w = canvas.clientWidth, h = canvas.clientHeight) {
    const p = lerp3('position', point);
    const dir = p.clone().sub(cam.position);
    const far = dir.length();
    ray.set(cam.position, dir.normalize());
    const hidden = lerp3('normal', point).dot(dir) > 0.1 || ray.intersectObject(mesh).some((hit) => hit.distance < far - 0.12);
    p.project(cam);
    return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, hidden };
  }

  return {
    project,
    touches: (point, tap) => lerp3('position', point).distanceTo(lerp3('position', tap)) < spotRadius(point) * 1.05,
    facing: () => Math.cos(state().azimuth),
    zoomedIn: () => state().distance < fit() * 0.85 || Math.abs(controls.target.y - height / 2) > height * 0.08,
    setShape(positions, cm, top) {
      geometry.attributes.position.array.set(positions);
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      uniforms.top.value = top ? 1 : 0;
      const before = height;
      height = cm / 10;
      limit();
      if (!camera.position.lengthSq()) place({ azimuth: 0, tilt: 0, distance: fit(), target: new THREE.Vector3(0, height / 2, 0) });
      else {
        const s = state();
        place({ ...s, distance: (s.distance * height) / before, target: s.target.multiplyScalar(height / before) });
      }
      camera.userData.fit = fit();
    },
    setPoints(points, selectedId) {
      uniforms.spotCount.value = points.length;
      uniforms.selected.value = points.findIndex((p) => p.id === selectedId);
      points.forEach((p, i) => {
        const c = lerp3('position', p);
        uniforms.spots.value[i].set(c.x, c.y, c.z, spotRadius(p));
        uniforms.spotNormals.value[i].copy(lerp3('normal', p).normalize());
      });
      dirty = true;
    },
    view: (name) => fly({ azimuth: VIEWS[name], tilt: 0, distance: fit(), target: new THREE.Vector3(0, height / 2, 0) }),
    lookAt(point) {
      const n = lerp3('normal', point);
      const close = state().distance < fit() * 0.8;
      fly({ ...(close && { target: lerp3('position', point) }), azimuth: Math.atan2(n.x, n.z), tilt: THREE.MathUtils.clamp(Math.asin(n.y / n.length()), -1.3, 1.3) });
    },
    zoom: (k) => fly({ distance: (flight?.to ?? state()).distance * k }),
    pan(k) {
      const s = flight?.to ?? state();
      const target = s.target.clone();
      target.y += k * s.distance * 0.12;
      fly({ target });
    },
    // Four clean full-body pictures for the report, drawn at a fixed size.
    snapshots(points, w, h) {
      const size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio(), selected = uniforms.selected.value;
      const cam = new THREE.PerspectiveCamera(16, w / h, 1, 300);
      const t = Math.tan((8 * Math.PI) / 180), distance = Math.max((height * 0.53) / t, (height * 0.3) / (t * cam.aspect));
      const target = new THREE.Vector3(0, height / 2, 0);
      uniforms.selected.value = -1;
      scene.background.set('#ffffff');
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      const shots = Object.entries(VIEWS).map(([name, azimuth]) => {
        cam.position.copy(polar(azimuth, 0, distance, target));
        cam.lookAt(target);
        cam.updateMatrixWorld();
        rig.quaternion.copy(cam.quaternion);
        renderer.render(scene, cam);
        const image = document.createElement('canvas');
        image.width = w;
        image.height = h;
        image.getContext('2d').drawImage(canvas, 0, 0);
        return { name, image, pins: points.map((p) => project(p, cam, w, h)) };
      });
      uniforms.selected.value = selected;
      scene.background.set(STAGE);
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y, false);
      draw();
      return shots;
    },
    maxPoints: MAX,
  };
}
