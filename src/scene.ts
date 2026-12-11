import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutlinePass } from "three/addons/postprocessing/OutlinePass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import type { PassageAlert, WallDistance } from "./core/measure";
import type { Placed } from "./core/placement";
import { WALL_HEIGHT, wallBoxes, type Box, type Room } from "./core/plan";
import { buildFurniture } from "./furniture";
import { createMaterial } from "./materials";
import { buildMeasuresGroup, disposeMeasuresGroup } from "./measures";

export type ViewMode = "3d" | "2d";

const WALL_TILE = 160;
const PARQUET_TILE = 120;
const BASEBOARD_HEIGHT = 8;
const BASEBOARD_THICKNESS = 1.5;
const BACKGROUND = "#e8e5de";
const CUT_WALL_HEIGHT = 20;

function scaleBoxUVs(geometry: THREE.BoxGeometry, tileCm: number) {
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    if (ay >= ax && ay >= az) uv.setXY(i, x / tileCm, z / tileCm);
    else if (az >= ax) uv.setXY(i, x / tileCm, y / tileCm);
    else uv.setXY(i, z / tileCm, y / tileCm);
  }
  uv.needsUpdate = true;
}

export function createScene(container: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.45;
  envScene.dispose();
  pmrem.dispose();

  const sun = new THREE.DirectionalLight("#ffe4c2", 1.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  sun.shadow.radius = 4;
  scene.add(new THREE.HemisphereLight("#fff1df", "#5c4634", 0.34), sun, sun.target);

  const camera = new THREE.PerspectiveCamera(45);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI / 2;
  controls.minDistance = 50;

  // up réglé avant OrbitControls pour que le repère interne d'orbite aligne +x à droite et +z vers le bas.
  const orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 10, WALL_HEIGHT + 1500);
  orthoCamera.up.set(0, 0, -1);
  const controls2d = new OrbitControls(orthoCamera, renderer.domElement);
  controls2d.enableRotate = false;
  controls2d.screenSpacePanning = true;
  controls2d.minZoom = 0.25;
  controls2d.maxZoom = 8;
  controls2d.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  controls2d.enabled = false;

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  const renderPass = new RenderPass(scene, camera);
  // Rayon et épaisseur en cm : les valeurs par défaut de GTAO supposent une scène en mètres.
  const aoPass = new GTAOPass(scene, camera, 1, 1);
  aoPass.updateGtaoMaterial({ radius: 35, thickness: 12, distanceFallOff: 1, scale: 1.15 });
  const outlinePass = new OutlinePass(new THREE.Vector2(1, 1), scene, camera);
  outlinePass.visibleEdgeColor.set("#3b82f6");
  outlinePass.hiddenEdgeColor.set("#1d4ed8");
  outlinePass.edgeStrength = 5;
  outlinePass.edgeThickness = 1.5;
  outlinePass.edgeGlow = 0.6;
  composer.addPass(renderPass);
  composer.addPass(aoPass);
  // Cotes dans une scène à part, dessinée après l'occlusion : sinon GTAO assombrit les étiquettes.
  const overlay = new THREE.Scene();
  const overlayPass = new RenderPass(overlay, camera);
  overlayPass.clear = false;
  composer.addPass(outlinePass);
  composer.addPass(overlayPass);
  composer.addPass(new OutputPass());

  let viewMode: ViewMode = "3d";
  let controlsEnabled = true;
  let orthoHalfHeight = 300;
  const activeCamera = (): THREE.Camera => (viewMode === "2d" ? orthoCamera : camera);

  function syncControls() {
    controls.enabled = controlsEnabled && viewMode === "3d";
    controls2d.enabled = controlsEnabled && viewMode === "2d";
  }

  function syncPasses() {
    renderPass.camera = activeCamera();
    overlayPass.camera = activeCamera();
    outlinePass.renderCamera = activeCamera();
    // GTAO compile sa caméra (perspective) à la création ; la vue du dessus s'en passe.
    aoPass.enabled = viewMode === "3d";
    // Vu du dessus, l'ombre des murs couvrirait une partie du plan.
    for (const { mesh } of walls) mesh.castShadow = viewMode === "3d";
    groundMesh.receiveShadow = viewMode === "3d";
  }

  // ShapeGeometry génère des UV en centimètres : répétition inverse de la taille de dalle.
  const floorMaterial = createMaterial("parquet", "#a68056", 0, 1 / PARQUET_TILE, 1 / PARQUET_TILE);
  const wallMaterial = createMaterial("plaster", "#d7d3ca", 0, 1, 1);
  const wallCapMaterial = new THREE.MeshStandardMaterial({ color: "#4a4743", roughness: 0.9 });
  const wallMaterials = [wallMaterial, wallMaterial, wallCapMaterial, wallMaterial, wallMaterial, wallMaterial];
  const baseboardMaterial = new THREE.MeshPhysicalMaterial({ color: "#f3f1ec", roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const groundMaterial = new THREE.MeshStandardMaterial({ color: "#d3cdc1", roughness: 1 });
  let roomGroup = new THREE.Group();
  let walls: { mesh: THREE.Mesh; point: THREE.Vector3; outward: THREE.Vector3 }[] = [];
  const toCamera = new THREE.Vector3();
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), groundMaterial);
  groundMesh.position.y = -1;
  groundMesh.receiveShadow = true;
  groundMesh.raycast = () => {};
  scene.add(groundMesh);
  let itemGroups: THREE.Group[] = [];
  let measuresGroup = new THREE.Group();
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  function aim(event: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, activeCamera());
  }

  function updateOrthoFrustum() {
    const aspect = container.clientWidth / (container.clientHeight || 1);
    orthoCamera.left = -orthoHalfHeight * aspect;
    orthoCamera.right = orthoHalfHeight * aspect;
    orthoCamera.top = orthoHalfHeight;
    orthoCamera.bottom = -orthoHalfHeight;
    orthoCamera.updateProjectionMatrix();
  }

  function resize() {
    const { clientWidth, clientHeight } = container;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setSize(clientWidth, clientHeight);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    updateOrthoFrustum();
  }
  resize();
  new ResizeObserver(resize).observe(container);
  // Vue maquette : un mur dont la caméra voit la face extérieure s'abaisse pour laisser voir la pièce.
  function cutWalls() {
    const cut = (CUT_WALL_HEIGHT + 1) / (WALL_HEIGHT + 1);
    for (const { mesh, point, outward } of walls) {
      const facing = viewMode === "3d" && toCamera.subVectors(camera.position, point).dot(outward) > 0;
      const target = facing ? cut : 1;
      if (Math.abs(mesh.scale.y - target) < 1e-3) continue;
      mesh.scale.y += (target - mesh.scale.y) * 0.2;
      mesh.position.y = ((WALL_HEIGHT + 1) * mesh.scale.y) / 2 - 1;
    }
  }
  renderer.setAnimationLoop(() => {
    cutWalls();
    composer.render();
  });

  function fitShadow(object: THREE.Object3D) {
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.z);
    const half = span * 0.65 + 40;
    sun.position.set(center.x - span * 0.45, Math.max(WALL_HEIGHT * 2, span * 0.85), center.z + span * 0.5);
    sun.target.position.set(center.x, 0, center.z);
    sun.target.updateMatrixWorld();
    sun.shadow.camera.left = -half;
    sun.shadow.camera.right = half;
    sun.shadow.camera.top = half;
    sun.shadow.camera.bottom = -half;
    sun.shadow.camera.near = 50;
    sun.shadow.camera.far = sun.position.distanceTo(sun.target.position) + span + WALL_HEIGHT;
    sun.shadow.camera.updateProjectionMatrix();
  }

  function frame(object: THREE.Object3D) {
    const sphere = new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere());
    const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfAngle = Math.min(halfFov, Math.atan(Math.tan(halfFov) * camera.aspect));
    const distance = sphere.radius / Math.sin(halfAngle);
    camera.position.set(0.4, 1.2, 1).setLength(distance).add(sphere.center);
    camera.near = 10;
    camera.far = distance * 10;
    camera.updateProjectionMatrix();
    controls.target.copy(sphere.center);
    controls.maxDistance = distance * 4;
    controls.update();
  }

  function frame2d(object: THREE.Object3D) {
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const aspect = container.clientWidth / (container.clientHeight || 1);
    orthoHalfHeight = Math.max(size.z / 2, size.x / (2 * aspect)) * 1.15;
    orthoCamera.zoom = 1;
    orthoCamera.position.set(center.x, WALL_HEIGHT + 500, center.z);
    orthoCamera.near = 10;
    orthoCamera.far = WALL_HEIGHT + 1500;
    updateOrthoFrustum();
    controls2d.target.set(center.x, 0, center.z);
    controls2d.update();
  }

  function disposeGroup(group: THREE.Object3D) {
    scene.remove(group);
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    group.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      geometries.add(child.geometry);
      if (Array.isArray(child.material)) child.material.forEach((m) => materials.add(m));
      else materials.add(child.material);
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }

  return {
    canvas: renderer.domElement,
    setControls(enabled: boolean) {
      controlsEnabled = enabled;
      syncControls();
    },
    setViewMode(mode: ViewMode) {
      viewMode = mode;
      if (mode === "2d" && roomGroup.children.length > 0) frame2d(roomGroup);
      syncControls();
      syncPasses();
    },
    showMeasures(distances: WallDistance[], passages: PassageAlert[]) {
      overlay.remove(measuresGroup);
      disposeMeasuresGroup(measuresGroup);
      measuresGroup = buildMeasuresGroup(distances, passages);
      overlay.add(measuresGroup);
    },
    showItems(list: { catalogId: string; box: Box; height: number; color: string; rotation: Placed["rotation"] }[], selected: number | null) {
      // Pendant un glisser, seule la position change : on garde le groupe au lieu de refaire géométries et matériaux.
      const previous = itemGroups;
      itemGroups = list.map(({ catalogId, box, height, color, rotation }, i) => {
        const turned = rotation % 180 !== 0;
        const spec = { id: catalogId, width: turned ? box.depth : box.width, depth: turned ? box.width : box.depth, height, color };
        const key = `${spec.id}|${spec.width}|${spec.depth}|${height}|${color}|${rotation}`;
        let group = previous[i];
        if (group?.userData.key !== key) {
          if (group) disposeGroup(group);
          group = buildFurniture(spec, rotation);
          group.userData.key = key;
          group.traverse((child) => (child.userData.itemIndex = i));
          scene.add(group);
        }
        group.position.set(box.x + box.width / 2, 0, box.z + box.depth / 2);
        group.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            child.material.emissive.set(i === selected ? "#3a6ea5" : "#000000");
            child.material.emissiveIntensity = i === selected ? 0.25 : 1;
          }
        });
        return group;
      });
      previous.slice(list.length).forEach(disposeGroup);
      outlinePass.selectedObjects = selected === null ? [] : [itemGroups[selected]];
    },
    pickItem(event: PointerEvent): number | null {
      aim(event);
      // Les murs comptent : un meuble caché derrière un mur ne s'attrape pas à travers lui.
      const hit = raycaster.intersectObjects([...itemGroups, ...roomGroup.children], true)[0];
      const index = hit?.object.userData.itemIndex;
      return typeof index === "number" ? index : null;
    },
    groundPoint(event: PointerEvent): { x: number; z: number } | null {
      aim(event);
      const point = raycaster.ray.intersectPlane(ground, new THREE.Vector3());
      return point && { x: point.x, z: point.z };
    },
    showRoom(room: Room) {
      scene.remove(roomGroup);
      roomGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) child.geometry.dispose();
      });
      roomGroup = new THREE.Group();

      // (x, -z) puis rotation : le sol retombe sur (x, 0, z), face vers le haut
      const shape = new THREE.Shape(room.points.map(([x, z]) => new THREE.Vector2(x, -z)));
      const floor = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
      const floorMesh = new THREE.Mesh(floor, floorMaterial);
      floorMesh.receiveShadow = true;
      roomGroup.add(floorMesh);

      walls = [];
      wallBoxes(room.points).forEach(({ x, z, width, depth }, i) => {
        // 1 cm sous le sol pour rejoindre le terrain extérieur sans fente.
        const geometry = new THREE.BoxGeometry(width, WALL_HEIGHT + 1, depth);
        scaleBoxUVs(geometry, WALL_TILE);
        const wall = new THREE.Mesh(geometry, wallMaterials);
        wall.position.set(x + width / 2, (WALL_HEIGHT - 1) / 2, z + depth / 2);
        wall.castShadow = viewMode === "3d";
        wall.receiveShadow = true;
        roomGroup.add(wall);

        const [a, b] = [room.points[i], room.points[(i + 1) % room.points.length]];
        const horizontal = a[1] === b[1];
        const outward = horizontal ? new THREE.Vector3(0, 0, z === a[1] ? 1 : -1) : new THREE.Vector3(x === a[0] ? 1 : -1, 0, 0);
        walls.push({ mesh: wall, point: new THREE.Vector3(a[0], 0, a[1]), outward });

        // Plinthe côté pièce, à l'opposé de la boîte du mur, prolongée aux deux bouts pour fermer les coins.
        const t = BASEBOARD_THICKNESS;
        const board = horizontal
          ? { x: Math.min(a[0], b[0]) - t, z: z === a[1] ? a[1] - t : a[1], width: Math.abs(b[0] - a[0]) + 2 * t, depth: t }
          : { x: x === a[0] ? a[0] - t : a[0], z: Math.min(a[1], b[1]) - t, width: t, depth: Math.abs(b[1] - a[1]) + 2 * t };
        const baseboard = new THREE.Mesh(new THREE.BoxGeometry(board.width, BASEBOARD_HEIGHT, board.depth), baseboardMaterial);
        baseboard.position.set(board.x + board.width / 2, BASEBOARD_HEIGHT / 2, board.z + board.depth / 2);
        baseboard.receiveShadow = true;
        roomGroup.add(baseboard);
      });

      const bounds = new THREE.Box3().setFromObject(roomGroup);
      const span = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z);
      groundMesh.scale.set(span * 16, 1, span * 16);
      groundMesh.position.set((bounds.min.x + bounds.max.x) / 2, -1, (bounds.min.z + bounds.max.z) / 2);
      scene.fog = new THREE.Fog(BACKGROUND, span * 3, span * 8);

      scene.add(roomGroup);
      fitShadow(roomGroup);
      frame(roomGroup);
      frame2d(roomGroup);
    },
  };
}
