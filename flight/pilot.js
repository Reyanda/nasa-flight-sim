import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/**
 * Exact two-bone IK seated rig pattern copied from GTAA's driver.js.
 * Aims connected bones preserving bind lengths with pole vectors so knees stay up
 * and elbows sit naturally beside the torso.
 */
function buildSeatedRig(source) {
  const model = clone(source);
  const seat = new T.Group();
  model.scale.multiplyScalar(0.995);
  seat.add(model);
  // Orient facing -Z (forward out the cockpit windshield)
  seat.rotation.y = Math.PI;
  const joints = {};
  model.traverse((o) => {
    if (o.isBone) joints[o.name.replace(/^mixamorig:?/, '')] = o;
  });
  seat.updateMatrixWorld(true);
  const position = (b) => new T.Vector3().setFromMatrixPosition(b.matrixWorld);
  const hips = position(joints.Hips);
  model.position.add(new T.Vector3(hips.x, -hips.y, hips.z));

  const q = new T.Quaternion();
  const parent = new T.Quaternion();
  const world = new T.Quaternion();

  function aim(a, b, dir) {
    if (!a || !b || !a.parent) return;
    const from = position(b).sub(position(a)).normalize();
    const to = dir.clone().normalize();
    q.setFromUnitVectors(from, to);
    world.setFromRotationMatrix(new T.Matrix4().extractRotation(a.matrixWorld));
    parent.setFromRotationMatrix(new T.Matrix4().extractRotation(a.parent.matrixWorld));
    a.quaternion.copy(parent.invert().multiply(q).multiply(world));
    a.updateMatrixWorld(true);
  }

  function limb(a, b, c, target, pole) {
    if (!a || !b || !c) return;
    const p = position(a);
    const m = position(b);
    const u = p.distanceTo(m);
    const v = m.distanceTo(position(c));
    const dir = target.clone().sub(p);
    const d = T.MathUtils.clamp(dir.length(), Math.abs(u - v) + 0.002, u + v - 0.002);
    dir.normalize();
    const along = (d * d + u * u - v * v) / (2 * d);
    const bend = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize().multiplyScalar(Math.sqrt(Math.max(0, u * u - along * along)));
    aim(a, b, bend.addScaledVector(dir, along));
    aim(b, c, p.clone().addScaledVector(dir, d).sub(position(b)));
  }

  return { model, seat, joints, limb, aim };
}

/**
 * Tailor the GTAA character into an authentic Airline Captain uniform:
 * - Double-breasted deep navy Captain blazer
 * - Crisp white pilot dress shirt front & collar + black silk captain tie
 * - Metallic gold blazer buttons & 4 gold rank sleeve stripes on both forearms
 * - Polished black dress shoes
 * - 3D gold 4-stripe shoulder epaulettes
 * - 3D gold Captain wings badge on left chest
 * - 3D Captain peaked visor cap (white crown, navy band, gold chinstrap, black visor, gold emblem)
 * - 3D gold-rimmed aviator sunglasses & aviation headset with boom mic
 */
function dressInCaptainUniform(model, joints) {
  // Ensure model is in clean neutral bind frame (0,0,0) before measuring/attaching accessories!
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.updateMatrixWorld(true);

  const bounds = new T.Box3().setFromObject(model);
  const height = bounds.max.y - bounds.min.y;
  const s = height > 0.2 ? height / 1.72 : 1.0;

  model.traverse((n) => {
    if (!n.isMesh) return;
    n.castShadow = n.receiveShadow = true;
    if (!n.isSkinnedMesh) return;

    let mat = n.material;
    // Fix GTAA exported skin BLEND material (same fix as actors.js)
    if (mat.name.endsWith('.body') && mat.map) {
      const skin = mat.map;
      skin.colorSpace = T.SRGBColorSpace;
      mat = n.material = new T.MeshLambertMaterial({ map: skin, emissiveMap: skin, emissive: 0x6b6b6b });
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.001)), vec3(0.84));`
        );
      };
    }

    // Crisp dark airline Captain navy suit (uniform jacket & trousers)
    if (mat.name.includes('casualsuit')) {
      mat = n.material = new T.MeshStandardMaterial({
        color: 0x0b1c3a,
        roughness: 0.62,
        metalness: 0.08,
      });
    }

    // Polished black leather captain dress shoes
    if (mat.name.includes('shoes')) {
      mat = n.material = new T.MeshStandardMaterial({ color: 0x101216, roughness: 0.25, metalness: 0.22 });
    }

    mat.transparent = false;
    mat.opacity = 1;
    mat.depthWrite = true;
    mat.side = T.DoubleSide;
    mat.alphaTest = /eyebrow|eyelash/i.test(n.name) ? 0.35 : /hair/i.test(n.name) ? 0.5 : 0;
    mat.needsUpdate = true;
  });

  // Shared Uniform Accessory Materials
  const goldMat = new T.MeshStandardMaterial({ color: 0xf6c945, metalness: 0.85, roughness: 0.22, emissive: 0x3b2900, emissiveIntensity: 0.35 });
  const navyMat = new T.MeshStandardMaterial({ color: 0x0a1830, roughness: 0.65, metalness: 0.12 });
  const whiteClothMat = new T.MeshStandardMaterial({ color: 0xf7f8fb, roughness: 0.68 });
  const tieMat = new T.MeshStandardMaterial({ color: 0x101319, roughness: 0.45, metalness: 0.1 });
  const blackGloss = new T.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.14, metalness: 0.32 });
  const lensMat = new T.MeshStandardMaterial({ color: 0x08101a, roughness: 0.08, metalness: 0.9 });

  const bonePos = (b) => new T.Vector3().setFromMatrixPosition(b.matrixWorld);
  const attachAtWorld = (bone, obj, wx, wy, wz) => {
    obj.position.set(wx, wy, wz);
    model.add(obj);
    obj.updateMatrixWorld(true);
    bone.attach(obj);
  };

  // === 1. Official Captain 4-Stripe Gold Shoulder Epaulettes ===
  for (const side of [-1, 1]) {
    const shBone = joints[side < 0 ? 'LeftShoulder' : 'RightShoulder'] || joints[side < 0 ? 'LeftArm' : 'RightArm'];
    const armBone = joints[side < 0 ? 'LeftArm' : 'RightArm'];
    if (shBone && armBone) {
      const sp = bonePos(shBone).lerp(bonePos(armBone), 0.55);
      const ep = new T.Group();
      const board = new T.Mesh(new T.BoxGeometry(0.115 * s, 0.018 * s, 0.056 * s), navyMat);
      ep.add(board);
      for (let i = 0; i < 4; i++) {
        const bar = new T.Mesh(new T.BoxGeometry(0.011 * s, 0.024 * s, 0.059 * s), goldMat);
        bar.position.set((-0.032 + i * 0.021) * s, 0.002 * s, 0);
        ep.add(bar);
      }
      const btn = new T.Mesh(new T.CylinderGeometry(0.007 * s, 0.007 * s, 0.025 * s, 10), goldMat);
      btn.position.set(-0.049 * s, 0.003 * s, 0);
      ep.add(btn);
      ep.rotation.z = -side * 0.22;
      attachAtWorld(shBone, ep, sp.x, sp.y + 0.040 * s, sp.z);
    }
  }

  // === 2. White Dress Shirt V-Front, Black Captain Tie, Double-Breasted Brass Buttons & Gold Wings ===
  const chestBone = joints.Spine2 || joints.Spine1 || joints.Spine;
  if (chestBone) {
    const cp = bonePos(chestBone);
    const frontZ = cp.z + 0.146 * s;

    // Crisp white dress shirt triangle front
    const shirt = new T.Group();
    const shirtShape = new T.Mesh(new T.ConeGeometry(0.075 * s, 0.18 * s, 3), whiteClothMat);
    shirtShape.rotation.z = Math.PI;
    shirtShape.scale.set(1.1, 1.0, 0.28);
    shirt.add(shirtShape);
    // Shirt collar band
    const collar = new T.Mesh(new T.CylinderGeometry(0.078 * s, 0.082 * s, 0.032 * s, 18), whiteClothMat);
    collar.position.set(0, 0.092 * s, -0.042 * s);
    shirt.add(collar);
    // Black silk captain necktie
    const knot = new T.Mesh(new T.BoxGeometry(0.028 * s, 0.024 * s, 0.018 * s), tieMat);
    knot.position.set(0, 0.074 * s, 0.012 * s);
    shirt.add(knot);
    const tieBody = new T.Mesh(new T.BoxGeometry(0.022 * s, 0.145 * s, 0.012 * s), tieMat);
    tieBody.position.set(0, -0.006 * s, 0.014 * s);
    shirt.add(tieBody);
    // Double-breasted gold brass blazer buttons (2x3)
    for (const bx of [-0.058, 0.058]) {
      for (let r = 0; r < 3; r++) {
        const b = new T.Mesh(new T.CylinderGeometry(0.011 * s, 0.011 * s, 0.012 * s, 12), goldMat);
        b.rotation.x = Math.PI / 2;
        b.position.set(bx * s, (-0.055 - r * 0.068) * s, 0.008 * s);
        shirt.add(b);
      }
    }
    // Gold Captain Wings Badge on left chest
    const wings = new T.Group();
    wings.add(new T.Mesh(new T.BoxGeometry(0.024 * s, 0.020 * s, 0.008 * s), goldMat));
    for (const ws of [-1, 1]) {
      const wing = new T.Mesh(new T.BoxGeometry(0.038 * s, 0.009 * s, 0.006 * s), goldMat);
      wing.position.set(ws * 0.028 * s, 0.002 * s, 0);
      wing.rotation.z = ws * 0.14;
      wings.add(wing);
    }
    wings.position.set(-0.095 * s, 0.022 * s, 0.008 * s);
    shirt.add(wings);

    attachAtWorld(chestBone, shirt, cp.x, cp.y + 0.06 * s, frontZ);
  }

  // === 3. 4 Gold Rank Sleeve Stripes on BOTH Forearms (near wrists!) ===
  for (const side of ['Left', 'Right']) {
    const fa = joints[side + 'ForeArm'];
    const hand = joints[side + 'Hand'];
    if (fa && hand) {
      const p1 = bonePos(fa);
      const p2 = bonePos(hand);
      const axis = p2.clone().sub(p1).normalize();
      const quat = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis);
      const cuff = new T.Group();
      cuff.quaternion.copy(quat);
      for (let i = 0; i < 4; i++) {
        const ring = new T.Mesh(new T.TorusGeometry(0.035 * s, 0.0032 * s, 8, 18), goldMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = (i - 1.5) * 0.013 * s;
        cuff.add(ring);
      }
      const pos = p1.clone().lerp(p2, 0.78);
      attachAtWorld(fa, cuff, pos.x, pos.y, pos.z);
    }
  }

  // === 4. Official Captain Peaked Visor Cap + Gold Aviator Sunglasses + Headset ===
  const head = joints.Head;
  if (head) {
    const hp = bonePos(head);
    const headGear = new T.Group();

    // Dark navy cap band
    const band = new T.Mesh(new T.CylinderGeometry(0.106 * s, 0.102 * s, 0.046 * s, 28), navyMat);
    band.position.set(0, 0.138 * s, 0.012 * s);
    band.scale.set(0.96, 1, 1.12);
    headGear.add(band);

    // Crisp white flared Captain crown
    const crown = new T.Mesh(new T.CylinderGeometry(0.138 * s, 0.106 * s, 0.058 * s, 28), whiteClothMat);
    crown.position.set(0, 0.186 * s, 0.008 * s);
    crown.scale.set(0.98, 1, 1.15);
    crown.rotation.x = -0.06;
    headGear.add(crown);

    // Gold bullion chinstrap cord
    const cord = new T.Mesh(new T.TorusGeometry(0.106 * s, 0.0055 * s, 8, 28, Math.PI), goldMat);
    cord.position.set(0, 0.122 * s, 0.032 * s);
    cord.rotation.x = Math.PI / 2;
    cord.rotation.z = Math.PI;
    cord.scale.set(0.97, 1.02, 1);
    headGear.add(cord);

    // Glossy black forward peaked visor bill
    const visor = new T.Mesh(new T.CylinderGeometry(0.116 * s, 0.116 * s, 0.012 * s, 24, 1, false, -Math.PI / 2, Math.PI), blackGloss);
    visor.position.set(0, 0.116 * s, 0.092 * s);
    visor.rotation.x = 0.24;
    visor.scale.set(0.92, 1, 0.85);
    headGear.add(visor);

    // Gold winged crest badge on front of cap
    const capEmblem = new T.Mesh(new T.BoxGeometry(0.042 * s, 0.024 * s, 0.012 * s), goldMat);
    capEmblem.position.set(0, 0.148 * s, 0.128 * s);
    headGear.add(capEmblem);
    const capStar = new T.Mesh(new T.SphereGeometry(0.009 * s, 8, 8), goldMat);
    capStar.position.set(0, 0.162 * s, 0.130 * s);
    headGear.add(capStar);

    // Classic gold-rimmed aviator sunglasses
    for (const side of [-1, 1]) {
      const lens = new T.Mesh(new T.SphereGeometry(0.029 * s, 20, 14), lensMat);
      lens.scale.set(1, 0.82, 0.2);
      lens.position.set(side * 0.034 * s, 0.072 * s, 0.142 * s);
      headGear.add(lens);
      const rim = new T.Mesh(new T.TorusGeometry(0.029 * s, 0.0025 * s, 8, 28), goldMat);
      rim.scale.y = 0.82;
      rim.position.set(side * 0.034 * s, 0.072 * s, 0.142 * s);
      headGear.add(rim);
      const arm = new T.Mesh(new T.BoxGeometry(0.005 * s, 0.005 * s, 0.105 * s), goldMat);
      arm.position.set(side * 0.070 * s, 0.076 * s, 0.092 * s);
      arm.rotation.y = -side * 0.13;
      headGear.add(arm);
    }
    const bridge = new T.Mesh(new T.BoxGeometry(0.022 * s, 0.004 * s, 0.006 * s), goldMat);
    bridge.position.set(0, 0.079 * s, 0.143 * s);
    headGear.add(bridge);

    // Aviation Headset (earcups + boom mic)
    for (const side of [-1, 1]) {
      const cup = new T.Mesh(new T.CylinderGeometry(0.034 * s, 0.034 * s, 0.028 * s, 16), blackGloss);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.098 * s, 0.056 * s, 0.014 * s);
      headGear.add(cup);
    }
    const micBoom = new T.Mesh(new T.CylinderGeometry(0.003 * s, 0.003 * s, 0.14 * s, 8), blackGloss);
    micBoom.rotation.x = Math.PI / 2.2;
    micBoom.rotation.z = -0.35;
    micBoom.position.set(-0.072 * s, 0.006 * s, 0.088 * s);
    headGear.add(micBoom);
    const micTip = new T.Mesh(new T.SphereGeometry(0.011 * s, 10, 8), blackGloss);
    micTip.position.set(-0.042 * s, -0.008 * s, 0.152 * s);
    headGear.add(micTip);

    attachAtWorld(head, headGear, hp.x, hp.y, hp.z);
  }
}

/**
 * Load the GTAA pilot model (sankofa_citizen_m_02.glb), dress him in Captain uniform,
 * seat him in the left Captain seat inside the cockpit, and IK his hands onto the yoke.
 */
export async function loadCaptainPilot(cockpit) {
  try {
    const gltf = await loader.loadAsync('./assets/sankofa_citizen_m_02.glb');
    // Dress the GTAA model FIRST in its clean neutral bind frame so every accessory lands anatomically!
    const jointsBind = {};
    gltf.scene.traverse((o) => {
      if (o.isBone) jointsBind[o.name.replace(/^mixamorig:?/, '')] = o;
    });
    dressInCaptainUniform(gltf.scene, jointsBind);
    const { seat, joints, limb, aim } = buildSeatedRig(gltf.scene);

    // Position Captain firmly in left cockpit seat (x = -0.58)
    seat.position.set(-0.58, -0.09, 0.16);
    cockpit.root.add(seat);

    // Temp vectors for world->local IK target transform
    const vLeftGrip = new T.Vector3();
    const vRightGrip = new T.Vector3();
    const invSeat = new T.Matrix4();

    // Update IK pose each frame so hands physically track the moving yoke!
    function update(s) {
      cockpit.root.updateMatrixWorld(true);
      const { leftGrip, rightGrip } = cockpit.captainYoke;
      leftGrip.getWorldPosition(vLeftGrip);
      rightGrip.getWorldPosition(vRightGrip);

      // Compute grip targets in the seat's un-rotated local frame (matching driver.js)
      invSeat.copy(cockpit.root.matrixWorld).invert();
      vLeftGrip.applyMatrix4(invSeat);
      vRightGrip.applyMatrix4(invSeat);

      const frame = seat.parent;
      seat.parent = null;
      seat.updateMatrixWorld(true);

      // Offset by seat origin in cockpit local frame so hands wrap snugly onto the yoke horns!
      const leftTarget = vLeftGrip.clone().sub(seat.position).add(new T.Vector3(0.02, -0.055, 0.06));
      const rightTarget = vRightGrip.clone().sub(seat.position).add(new T.Vector3(-0.02, -0.055, 0.06));

      for (const [side, sign, grip] of [
        ['Left', -1, leftTarget],
        ['Right', 1, rightTarget],
      ]) {
        const bone = (k) => joints[side + k];
        // Hands follow the yoke handles!
        limb(bone('Arm'), bone('ForeArm'), bone('Hand'), grip, new T.Vector3(sign * 0.45, -1.0, 0.22));
        // Feet rest on rudder pedals, deflecting slightly with rudder input
        const pedalZ = -0.84 - sign * s.rudder * 0.045;
        const footTarget = new T.Vector3(sign * 0.125, -0.29, pedalZ);
        limb(bone('UpLeg'), bone('Leg'), bone('Foot'), footTarget, new T.Vector3(sign * 0.12, 0.9, -0.6));
        if (bone('ToeBase')) aim(bone('Foot'), bone('ToeBase'), new T.Vector3(0, -0.25, -1));
      }

      // Subtle natural head turn toward runway / bank direction
      if (joints.Head) {
        joints.Head.rotation.y = T.MathUtils.clamp(-s.roll * 0.22, -0.25, 0.25);
        joints.Head.rotation.x = T.MathUtils.clamp(-s.pitch * 0.18 + 0.04, -0.18, 0.22);
      }

      seat.parent = frame;
      seat.updateMatrixWorld(true);
    }

    return { seat, update, loaded: true };
  } catch (err) {
    console.warn('Could not load GTAA Captain GLB:', err);
    return { seat: null, update: () => {}, loaded: false, error: String(err) };
  }
}
