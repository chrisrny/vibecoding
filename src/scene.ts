import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { WALL_HEIGHT, wallBoxes, type Box, type Room } from "./core/plan";

export function createScene(container: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#f4f4f2");
  const light = new THREE.DirectionalLight("#ffffff", 1.8);
  light.position.set(1, 3, 2);
  scene.add(new THREE.AmbientLight("#ffffff", 1.4), light);

  const camera = new THREE.PerspectiveCamera(45);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI / 2;
  controls.minDistance = 50;

  const floorMaterial = new THREE.MeshLambertMaterial({ color: "#b89a74" });
  const wallMaterial = new THREE.MeshLambertMaterial({ color: "#d9d6cf" });
  let roomGroup = new THREE.Group();
  let itemMeshes: THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>[] = [];
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  function aim(event: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  }

  function resize() {
    const { clientWidth, clientHeight } = container;
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  new ResizeObserver(resize).observe(container);
  renderer.setAnimationLoop(() => renderer.render(scene, camera));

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

  return {
    canvas: renderer.domElement,
    setControls(enabled: boolean) {
      controls.enabled = enabled;
    },
    showItems(list: { box: Box; height: number; color: string }[], selected: number | null, ghost = false) {
      for (const mesh of itemMeshes) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      itemMeshes = list.map(({ box, height, color }, i) => {
        const material = new THREE.MeshLambertMaterial({ color, transparent: ghost, opacity: ghost ? 0.45 : 1, depthWrite: !ghost });
        if (i === selected) material.emissive.set("#3a6ea5");
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(box.width, height, box.depth), material);
        mesh.position.set(box.x + box.width / 2, height / 2, box.z + box.depth / 2);
        scene.add(mesh);
        return mesh;
      });
    },
    pickItem(event: PointerEvent): number | null {
      aim(event);
      // Les murs comptent : un meuble caché derrière un mur ne s'attrape pas à travers lui.
      const hit = raycaster.intersectObjects([...itemMeshes, ...roomGroup.children])[0];
      const index = hit ? itemMeshes.indexOf(hit.object as (typeof itemMeshes)[number]) : -1;
      return index === -1 ? null : index;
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
      roomGroup.add(new THREE.Mesh(floor, floorMaterial));

      for (const { x, z, width, depth } of wallBoxes(room.points)) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(width, WALL_HEIGHT, depth), wallMaterial);
        wall.position.set(x + width / 2, WALL_HEIGHT / 2, z + depth / 2);
        roomGroup.add(wall);
      }

      scene.add(roomGroup);
      frame(roomGroup);
    },
  };
}
