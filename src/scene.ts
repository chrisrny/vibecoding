import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { PassageAlert, WallDistance } from "./core/measure";
import type { Placed } from "./core/placement";
import { WALL_HEIGHT, wallBoxes, type Box, type Room } from "./core/plan";
import { buildFurniture } from "./furniture";
import { createMaterial } from "./materials";
import { buildMeasuresGroup, disposeMeasuresGroup } from "./measures";

export type ViewMode = "3d" | "2d";

const WALL_TILE = 160;
const PARQUET_TILE = 120;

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
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#e8e5de");

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.4;
  envScene.dispose();
  pmrem.dispose();

  const sun = new THREE.DirectionalLight("#fff5e6", 1.65);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  sun.shadow.radius = 2.5;
  scene.add(new THREE.HemisphereLight("#f2f6fb", "#8f7960", 0.32), sun, sun.target);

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

  let viewMode: ViewMode = "3d";
  let controlsEnabled = true;
  let orthoHalfHeight = 300;
  const activeCamera = (): THREE.Camera => (viewMode === "2d" ? orthoCamera : camera);

  function syncControls() {
    controls.enabled = controlsEnabled && viewMode === "3d";
    controls2d.enabled = controlsEnabled && viewMode === "2d";
  }

  // ShapeGeometry génère des UV en centimètres : répétition inverse de la taille de dalle.
  const floorMaterial = createMaterial("parquet", "#a68056", 0, 1 / PARQUET_TILE, 1 / PARQUET_TILE);
  const wallMaterial = createMaterial("plaster", "#d7d3ca", 0, 1, 1);
  let roomGroup = new THREE.Group();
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
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    updateOrthoFrustum();
  }
  resize();
  new ResizeObserver(resize).observe(container);
  renderer.setAnimationLoop(() => renderer.render(scene, activeCamera()));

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
    },
    showMeasures(distances: WallDistance[], passages: PassageAlert[]) {
      scene.remove(measuresGroup);
      disposeMeasuresGroup(measuresGroup);
      measuresGroup = buildMeasuresGroup(distances, passages);
      scene.add(measuresGroup);
    },
    showItems(list: { catalogId: string; box: Box; height: number; color: string; rotation: Placed["rotation"] }[], selected: number | null) {
      for (const group of itemGroups) {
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
      itemGroups = list.map(({ catalogId, box, height, color, rotation }, i) => {
        const turned = rotation % 180 !== 0;
        const group = buildFurniture(
          { id: catalogId, width: turned ? box.depth : box.width, depth: turned ? box.width : box.depth, height, color },
          rotation,
        );
        group.position.set(box.x + box.width / 2, 0, box.z + box.depth / 2);
        group.traverse((child) => {
          child.userData.itemIndex = i;
          if (i === selected && child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            child.material.emissive.set("#3a6ea5");
            child.material.emissiveIntensity = 0.65;
          }
        });
        scene.add(group);
        return group;
      });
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

      for (const { x, z, width, depth } of wallBoxes(room.points)) {
        const geometry = new THREE.BoxGeometry(width, WALL_HEIGHT, depth);
        scaleBoxUVs(geometry, WALL_TILE);
        const wall = new THREE.Mesh(geometry, wallMaterial);
        wall.position.set(x + width / 2, WALL_HEIGHT / 2, z + depth / 2);
        wall.receiveShadow = true;
        roomGroup.add(wall);
      }

      scene.add(roomGroup);
      fitShadow(roomGroup);
      frame(roomGroup);
      frame2d(roomGroup);
    },
  };
}
