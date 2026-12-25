import * as THREE from 'three';
import type { PropertyCategory } from '../../types/b2';
import type { ArchitecturalTextures } from './proceduralTextures';

export interface BuildingMaterials {
  stone: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  bronze: THREE.MeshPhysicalMaterial;
  darkFrame: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  water: THREE.MeshPhysicalMaterial;
  timber: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createBuildingMaterials(
  textures: ArchitecturalTextures,
  isSoftwareGl: boolean
): BuildingMaterials {
  const stone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.travertineMap,
    bumpMap: textures.travertineBump,
    bumpScale: 0.04,
    roughness: 0.86,
    metalness: 0.04,
  });

  const concrete = new THREE.MeshStandardMaterial({
    color: 0xcbd4de,
    roughness: 0.84,
    metalness: 0.05,
  });

  const bronze = new THREE.MeshPhysicalMaterial({
    color: 0x8a5628,
    roughness: 0.28,
    metalness: 0.88,
    clearcoat: 0.35,
  });

  const darkFrame = new THREE.MeshStandardMaterial({
    color: 0x162231,
    roughness: 0.36,
    metalness: 0.65,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x2c5c6e,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: isSoftwareGl ? 0.78 : 0.82,
    transmission: isSoftwareGl ? 0 : 0.28,
    ior: 1.5,
  });

  const water = new THREE.MeshPhysicalMaterial({
    color: 0x0f6b7c,
    roughness: 0.09,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });

  const timber = new THREE.MeshStandardMaterial({
    color: 0x7c5334,
    roughness: 0.72,
    metalness: 0.02,
  });

  const foliage = new THREE.MeshStandardMaterial({
    color: 0x3b6e4c,
    roughness: 0.85,
    metalness: 0.0,
  });

  const trunk = new THREE.MeshStandardMaterial({
    color: 0x5c4332,
    roughness: 0.92,
    metalness: 0.0,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  });

  return {
    stone,
    concrete,
    bronze,
    darkFrame,
    glass,
    water,
    timber,
    foliage,
    trunk,
    contactShadow,
    dispose: () => {
      stone.dispose();
      concrete.dispose();
      bronze.dispose();
      darkFrame.dispose();
      glass.dispose();
      water.dispose();
      timber.dispose();
      foliage.dispose();
      trunk.dispose();
      contactShadow.dispose();
    },
  };
}

function addShadowDisc(group: THREE.Group, mats: BuildingMaterials, radius: number) {
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 32), mats.contactShadow);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.015;
  group.add(disc);
}

function createPalmTree(mats: BuildingMaterials, scale = 1): THREE.Group {
  const palm = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 1.45, 7), mats.trunk);
  trunk.position.y = 0.725;
  trunk.castShadow = true;
  palm.add(trunk);

  // Crown made of 6 angled fronds
  const frondGeo = new THREE.BoxGeometry(0.14, 0.03, 0.92);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(frondGeo, mats.foliage);
    frond.position.set(Math.sin(angle) * 0.34, 1.46, Math.cos(angle) * 0.34);
    frond.rotation.y = angle;
    frond.rotation.x = 0.42;
    frond.castShadow = true;
    palm.add(frond);
  }
  palm.scale.setScalar(scale);
  return palm;
}

export interface BuiltBuilding {
  group: THREE.Group;
  explodableLayers: Array<{ object: THREE.Object3D; baseY: number; level: number }>;
  hitBox: THREE.Mesh;
}

/**
 * Builds a grounded composite architectural model (7-12 parts) per property category.
 */
export function buildPropertyModel(
  category: PropertyCategory,
  floors: number,
  mats: BuildingMaterials,
  propertyId: string,
  highlight = false
): BuiltBuilding {
  const group = new THREE.Group();
  group.name = `building_${propertyId}`;
  const explodableLayers: Array<{ object: THREE.Object3D; baseY: number; level: number }> = [];

  const registerLayer = (obj: THREE.Object3D, level: number) => {
    explodableLayers.push({ object: obj, baseY: obj.position.y, level });
  };

  if (category === 'villa') {
    addShadowDisc(group, mats, 4.1);

    // Podium base flush on ground
    const podium = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 4.8), mats.concrete);
    podium.position.y = 0.12;
    podium.receiveShadow = true;
    podium.castShadow = true;
    group.add(podium);

    // Courtyard reflecting pool
    const poolFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 1.2), mats.darkFrame);
    poolFrame.position.set(-1.3, 0.28, 1.55);
    group.add(poolFrame);

    const poolWater = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 1.0), mats.water);
    poolWater.position.set(-1.3, 0.30, 1.55);
    group.add(poolWater);

    // Ground floor travertine wing
    const gFloor = new THREE.Group();
    const gWall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.35, 2.5), mats.stone);
    gWall.position.set(0.35, 0.915, -0.55);
    gWall.castShadow = true;
    gWall.receiveShadow = true;
    gFloor.add(gWall);

    const gGlass = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.15, 0.14), mats.glass);
    gGlass.position.set(0.1, 0.85, 0.72);
    gFloor.add(gGlass);

    const gTimber = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.2, 0.16), mats.timber);
    gTimber.position.set(-1.6, 0.86, 0.71);
    gFloor.add(gTimber);
    group.add(gFloor);
    registerLayer(gFloor, 0);

    // Cantilevered upper floor slab + glazed pavilion
    const uFloor = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.22, 3.3), mats.concrete);
    slab.position.set(0.15, 1.70, -0.25);
    slab.castShadow = true;
    slab.receiveShadow = true;
    uFloor.add(slab);

    const uVolume = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.25, 2.4), mats.stone);
    uVolume.position.set(-0.55, 2.43, -0.55);
    uVolume.castShadow = true;
    uVolume.receiveShadow = true;
    uFloor.add(uVolume);

    const uGlass = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.05, 0.16), mats.glass);
    uGlass.position.set(-0.45, 2.38, 0.67);
    uFloor.add(uGlass);

    // Terrace bronze rail
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 0.08), mats.bronze);
    rail.position.set(1.85, 1.98, 1.25);
    uFloor.add(rail);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.18, 3.4), mats.concrete);
    roof.position.set(0.0, 3.14, -0.30);
    roof.castShadow = true;
    uFloor.add(roof);

    // Roof pergola accent slats
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.2), mats.bronze);
      slat.position.set(1.6 + i * 0.26, 3.28, -0.1);
      uFloor.add(slat);
    }

    group.add(uFloor);
    registerLayer(uFloor, 1);

    // Two courtyard palm trees
    const p1 = createPalmTree(mats, 0.92);
    p1.position.set(2.15, 0.24, 1.6);
    group.add(p1);
    const p2 = createPalmTree(mats, 0.72);
    p2.position.set(-2.25, 0.24, 0.95);
    group.add(p2);
  } else if (category === 'apartment') {
    addShadowDisc(group, mats, 3.3);
    const clampedFloors = Math.min(Math.max(floors, 5), 11);
    const towerHeight = clampedFloors * 0.52 + 1.0;

    // Travertine podium
    const podium = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 3.8), mats.stone);
    podium.position.y = 0.425;
    podium.castShadow = true;
    podium.receiveShadow = true;
    group.add(podium);

    const podiumTrim = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.12, 3.96), mats.bronze);
    podiumTrim.position.y = 0.88;
    group.add(podiumTrim);

    // Tower glass core + bronze vertical louvers
    const mainShaft = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(2.8, towerHeight, 2.4), mats.glass);
    core.position.set(0, 0.94 + towerHeight / 2, 0);
    core.castShadow = true;
    mainShaft.add(core);

    const sidePierL = new THREE.Mesh(new THREE.BoxGeometry(0.42, towerHeight + 0.1, 2.5), mats.stone);
    sidePierL.position.set(-1.35, 0.94 + towerHeight / 2, 0);
    sidePierL.castShadow = true;
    mainShaft.add(sidePierL);

    const sidePierR = new THREE.Mesh(new THREE.BoxGeometry(0.42, towerHeight + 0.1, 2.5), mats.stone);
    sidePierR.position.set(1.35, 0.94 + towerHeight / 2, 0);
    sidePierR.castShadow = true;
    mainShaft.add(sidePierR);

    // Vertical bronze louver fins
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, towerHeight, 0.16), mats.bronze);
      fin.position.set(i * 0.52, 0.94 + towerHeight / 2, 1.24);
      mainShaft.add(fin);
    }

    // Horizontal floor slab bands
    const slabCount = Math.min(clampedFloors, 7);
    for (let s = 1; s <= slabCount; s++) {
      const y = 0.94 + (towerHeight / slabCount) * s;
      const band = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.08, 2.58), mats.darkFrame);
      band.position.y = y;
      mainShaft.add(band);
    }
    group.add(mainShaft);
    registerLayer(mainShaft, 1);

    // Stepped penthouse crown
    const crown = new THREE.Group();
    const penthouse = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 1.8), mats.concrete);
    penthouse.position.set(0, 0.94 + towerHeight + 0.36, 0);
    penthouse.castShadow = true;
    crown.add(penthouse);

    const crownCap = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 2.0), mats.bronze);
    crownCap.position.set(0, 0.94 + towerHeight + 0.78, 0);
    crown.add(crownCap);
    group.add(crown);
    registerLayer(crown, 2);

    const p1 = createPalmTree(mats, 0.75);
    p1.position.set(1.6, 0, 1.55);
    group.add(p1);
  } else if (category === 'commercial' || category === 'office_space') {
    addShadowDisc(group, mats, 3.8);
    const bodyHeight = Math.min(Math.max(floors, 3), 7) * 0.62;

    const podium = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.95, 3.8), mats.stone);
    podium.position.y = 0.475;
    podium.castShadow = true;
    podium.receiveShadow = true;
    group.add(podium);

    const entryCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.8), mats.bronze);
    entryCanopy.position.set(0, 0.72, 2.15);
    entryCanopy.castShadow = true;
    group.add(entryCanopy);

    // Recessed glazed upper office stack
    const upper = new THREE.Group();
    const glassBlock = new THREE.Mesh(new THREE.BoxGeometry(4.5, bodyHeight, 3.2), mats.glass);
    glassBlock.position.y = 0.95 + bodyHeight / 2;
    glassBlock.castShadow = true;
    upper.add(glassBlock);

    // Dark steel exoskeleton mullions
    for (let x = -2; x <= 2; x++) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, bodyHeight + 0.08, 3.36), mats.darkFrame);
      col.position.set(x * 1.05, 0.95 + bodyHeight / 2, 0);
      upper.add(col);
    }
    const tiers = Math.max(2, Math.min(floors, 4));
    for (let t = 1; t <= tiers; t++) {
      const floorRing = new THREE.Mesh(
        new THREE.BoxGeometry(4.78, 0.14, 3.46),
        category === 'commercial' ? mats.concrete : mats.darkFrame
      );
      floorRing.position.y = 0.95 + (bodyHeight / tiers) * t;
      upper.add(floorRing);
    }
    group.add(upper);
    registerLayer(upper, 1);

    // Roof cornice & recessed terrace
    const roofGroup = new THREE.Group();
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.22, 3.55), mats.bronze);
    cornice.position.y = 0.95 + bodyHeight + 0.11;
    roofGroup.add(cornice);

    const mechCore = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 1.3), mats.stone);
    mechCore.position.set(-0.5, 0.95 + bodyHeight + 0.44, -0.4);
    roofGroup.add(mechCore);
    group.add(roofGroup);
    registerLayer(roofGroup, 2);
  } else {
    // Investment Land parcel with sculpted boundary wall & corner beacons
    addShadowDisc(group, mats, 3.6);
    const parcel = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.22, 4.0), mats.stone);
    parcel.position.y = 0.11;
    parcel.receiveShadow = true;
    group.add(parcel);

    const lawn = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.08, 3.5), mats.foliage);
    lawn.position.y = 0.25;
    group.add(lawn);

    const corners: [number, number][] = [
      [-2.35, -1.95],
      [2.35, -1.95],
      [-2.35, 1.95],
      [2.35, 1.95],
    ];
    for (const [cx, cz] of corners) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.85, 8), mats.bronze);
      bollard.position.set(cx, 0.425, cz);
      bollard.castShadow = true;
      group.add(bollard);
    }
    const p1 = createPalmTree(mats, 0.8);
    p1.position.set(-1.3, 0.28, -0.9);
    group.add(p1);
  }

  // Highlight ring beneath selected property in district showcase
  if (highlight) {
    const ringGeo = new THREE.RingGeometry(3.15, 3.42, 40);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x0f4c5c,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    group.add(ring);
  }

  // Invisible simplified proxy hitbox for cheap raycasting
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 6.2, 4.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = 3.1;
  hitBox.userData = { propertyId };
  hitBox.layers.set(1);
  group.add(hitBox);

  return { group, explodableLayers, hitBox };
}
