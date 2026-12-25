import * as THREE from 'three';

export interface ArchitecturalTextures {
  travertineMap: THREE.CanvasTexture;
  travertineBump: THREE.CanvasTexture;
  plazaGridMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createArchitecturalTextures(maxAnisotropy: number): ArchitecturalTextures {
  // 1. Warm Iraqi travertine / limestone tile albedo + bump
  const travCanvas = document.createElement('canvas');
  travCanvas.width = 256;
  travCanvas.height = 256;
  const tCtx = travCanvas.getContext('2d')!;
  tCtx.fillStyle = '#c8b69c';
  tCtx.fillRect(0, 0, 256, 256);

  // Subtle horizontal sedimentary veins
  for (let y = 0; y < 256; y += 2) {
    const shade = 186 + Math.sin(y * 0.14) * 10 + ((y * 17) % 11);
    tCtx.fillStyle = `rgba(${shade - 14}, ${shade - 26}, ${shade - 44}, 0.34)`;
    tCtx.fillRect(0, y, 256, 2);
  }
  // Ashlar block joints
  tCtx.strokeStyle = 'rgba(92, 78, 60, 0.36)';
  tCtx.lineWidth = 2;
  for (let row = 0; row < 4; row++) {
    const ry = row * 64;
    tCtx.beginPath();
    tCtx.moveTo(0, ry);
    tCtx.lineTo(256, ry);
    tCtx.stroke();
    const offset = row % 2 === 0 ? 0 : 64;
    for (let col = offset; col < 256; col += 128) {
      tCtx.beginPath();
      tCtx.moveTo(col, ry);
      tCtx.lineTo(col, ry + 64);
      tCtx.stroke();
    }
  }
  const travertineMap = new THREE.CanvasTexture(travCanvas);
  travertineMap.colorSpace = THREE.SRGBColorSpace;
  travertineMap.wrapS = THREE.RepeatWrapping;
  travertineMap.wrapT = THREE.RepeatWrapping;
  travertineMap.repeat.set(2, 2);
  travertineMap.anisotropy = maxAnisotropy;

  // Linear bump map matching stone joints
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#cfcfcf';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const v = 180 + ((i * 29) % 55);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(x, y, 8, 2);
  }
  bCtx.strokeStyle = '#484848';
  bCtx.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    const ry = row * 64;
    bCtx.beginPath();
    bCtx.moveTo(0, ry);
    bCtx.lineTo(256, ry);
    bCtx.stroke();
    const offset = row % 2 === 0 ? 0 : 64;
    for (let col = offset; col < 256; col += 128) {
      bCtx.beginPath();
      bCtx.moveTo(col, ry);
      bCtx.lineTo(col, ry + 64);
      bCtx.stroke();
    }
  }
  const travertineBump = new THREE.CanvasTexture(bumpCanvas);
  travertineBump.wrapS = THREE.RepeatWrapping;
  travertineBump.wrapT = THREE.RepeatWrapping;
  travertineBump.repeat.set(2, 2);
  travertineBump.anisotropy = maxAnisotropy;

  // 2. Architectural site plaza paving grid
  const plazaCanvas = document.createElement('canvas');
  plazaCanvas.width = 256;
  plazaCanvas.height = 256;
  const pCtx = plazaCanvas.getContext('2d')!;
  pCtx.fillStyle = '#d3dde6';
  pCtx.fillRect(0, 0, 256, 256);
  pCtx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  pCtx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    pCtx.beginPath();
    pCtx.moveTo(i, 0);
    pCtx.lineTo(i, 256);
    pCtx.stroke();
    pCtx.beginPath();
    pCtx.moveTo(0, i);
    pCtx.lineTo(256, i);
    pCtx.stroke();
  }
  const plazaGridMap = new THREE.CanvasTexture(plazaCanvas);
  plazaGridMap.colorSpace = THREE.SRGBColorSpace;
  plazaGridMap.wrapS = THREE.RepeatWrapping;
  plazaGridMap.wrapT = THREE.RepeatWrapping;
  plazaGridMap.repeat.set(8, 8);
  plazaGridMap.anisotropy = maxAnisotropy;

  // 3. Soft radial contact shadow disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);

  return {
    travertineMap,
    travertineBump,
    plazaGridMap,
    contactShadowMap,
    dispose: () => {
      travertineMap.dispose();
      travertineBump.dispose();
      plazaGridMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
