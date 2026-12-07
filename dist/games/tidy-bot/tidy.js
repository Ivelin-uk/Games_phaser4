import { cleanNearbySpots, moveCleaner } from './tidy-logic.js';

const $ = id => document.getElementById(id);
const RUN_SECONDS = 60;
const SHOP_SIZE = 24;
let resizeScene = () => {};

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    console.error('Could not toggle fullscreen mode.', error);
    $('announcement').textContent = 'Целият екран не е достъпен в този браузър.';
  }
}

$('fullscreen').addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', () => {
  const active = Boolean(document.fullscreenElement);
  document.documentElement.classList.toggle('fullscreen-active', active);
  $('fullscreen').textContent = active ? 'Изход от цял екран' : 'Цял екран';
  resizeScene();
});
window.addEventListener('keydown', event => {
  if (event.code === 'KeyF' && !event.repeat) toggleFullscreen();
});

let best = 0;
try {
  best = Math.max(0, Number(localStorage.getItem('tidy-bot-best')) || 0);
} catch {}
$('best').textContent = String(best);

function showOverlay(title, description, primary, secondary = '') {
  $('overlay-title').textContent = title;
  $('overlay-description').textContent = description;
  $('primary').textContent = primary;
  $('secondary').textContent = secondary;
  $('secondary').classList.toggle('hidden', !secondary);
  $('overlay').classList.remove('hidden');
}

function hideOverlay() {
  $('overlay').classList.add('hidden');
  $('board').focus({ preventScroll: true });
}

function saveBest(score) {
  if (score <= best) return;
  best = score;
  try {
    localStorage.setItem('tidy-bot-best', String(best));
  } catch {}
}

let THREE;
try {
  THREE = await import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js');
} catch (error) {
  console.error('Three.js could not be loaded.', error);
  showOverlay('3D сцената не се зареди.', 'Провери интернет връзката и опитай отново.', 'Презареди');
  $('primary').addEventListener('click', () => window.location.reload());
  $('secondary').classList.add('hidden');
}

if (THREE) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  } catch (error) {
    console.error('WebGL renderer could not be created.', error);
    showOverlay('3D сцената не се зареди.', 'Браузърът или устройството не поддържа WebGL.', 'Презареди');
    $('primary').addEventListener('click', () => window.location.reload());
    $('secondary').classList.add('hidden');
  }

  if (renderer) {
    const board = $('board');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x172326);
    scene.fog = new THREE.Fog(0x172326, 16, 29);
    const camera = new THREE.PerspectiveCamera(42, 760 / 560, 0.1, 60);
    camera.position.set(0, 5, 12);
    camera.lookAt(0, 1, 6);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(board.clientWidth, board.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    board.insertBefore(renderer.domElement, $('overlay'));

    scene.add(new THREE.HemisphereLight(0xd7edda, 0x4a3530, 2.1));
    const ceilingLight = new THREE.DirectionalLight(0xffedcf, 3.2);
    ceilingLight.position.set(-4, 10, 5);
    ceilingLight.castShadow = true;
    ceilingLight.shadow.mapSize.set(1024, 1024);
    ceilingLight.shadow.camera.left = -9;
    ceilingLight.shadow.camera.right = 9;
    ceilingLight.shadow.camera.top = 9;
    ceilingLight.shadow.camera.bottom = -9;
    ceilingLight.shadow.camera.updateProjectionMatrix();
    scene.add(ceilingLight);

    const material = (color, roughness = .82) => new THREE.MeshStandardMaterial({ color, roughness });
    const floorMaterial = material(0x60766c);
    const shelfMaterial = material(0x75563b);
    const shelfEdgeMaterial = material(0xb08757);
    const productMaterials = [0x82b68b, 0xd4a75d, 0xc36d5f, 0x8eabc0, 0xd9d3b3].map(color => material(color, .55));

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(SHOP_SIZE, SHOP_SIZE), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -.02;
    floor.receiveShadow = true;
    scene.add(floor);

    const addBox = (parent, size, position, boxMaterial, castShadow = true) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), boxMaterial);
      mesh.position.set(...position);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    const shelves = [];
    for (const z of [-2.25, 1.45]) {
      for (const x of [-3.15, 0, 3.15]) {
        const rack = new THREE.Group();
        rack.position.set(x, 0, z);
        scene.add(rack);
        for (const side of [-.72, .72]) {
          addBox(rack, [.12, 1.45, .12], [side, .75, 0], shelfMaterial);
        }
        for (const y of [.22, .7, 1.18]) {
          addBox(rack, [1.55, .1, 1.28], [0, y, 0], shelfEdgeMaterial);
          for (let item = 0; item < 3; item++) {
            const box = addBox(
              rack,
              [.34, .32 + (item % 2) * .1, .35],
              [-.48 + item * .48, y + .25, -.04],
              productMaterials[(item + Math.round((x + 4) * 2) + Math.round(z)) % productMaterials.length]
            );
            box.rotation.y = (item - 1) * .08;
          }
        }
        shelves.push({ x, z, width: 1.62, depth: 1.45 });
      }
    }

    const checkout = new THREE.Group();
    checkout.position.set(4.25, 0, 3.05);
    scene.add(checkout);
    addBox(checkout, [1.45, .76, .86], [0, .4, 0], shelfMaterial);
    addBox(checkout, [1.6, .12, .96], [0, .84, 0], shelfEdgeMaterial);
    addBox(checkout, [.36, .34, .12], [-.3, 1.05, -.28], material(0x283b3c), false);
    shelves.push({ x: 4.25, z: 3.05, width: 1.65, depth: 1.1 });

    const cleaner = new THREE.Group();
    scene.add(cleaner);
    addBox(cleaner, [.78, .42, .95], [0, .43, -.08], material(0xe3ad4f));
    addBox(cleaner, [.53, .16, .43], [0, .72, -.1], material(0xf1d37e));
    const brush = new THREE.Group();
    brush.position.set(0, .08, .55);
    const brushDisc = new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .1, 16), material(0x467c70, .5));
    brushDisc.castShadow = true;
    brush.add(brushDisc);
    for (let bladeIndex = 0; bladeIndex < 3; bladeIndex++) {
      const blade = new THREE.Group();
      blade.rotation.y = bladeIndex * Math.PI * 2 / 3;
      addBox(blade, [.13, .045, .38], [0, .07, .22], material(0x9bd6c3, .55), false);
      brush.add(blade);
    }
    cleaner.add(brush);
    const wheelMaterial = material(0x293533);
    for (const x of [-.43, .43]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, .12, 12), wheelMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, .22, -.2);
      cleaner.add(wheel);
    }
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, .8, 8), material(0x566b61));
    handle.position.set(0, 1.02, -.48);
    handle.rotation.x = -.35;
    cleaner.add(handle);
    addBox(cleaner, [.5, .08, .08], [0, 1.39, -.62], material(0x374b44));

    const spotPositions = [
      [-4.7, -4.65], [-1.6, -4.6], [1.7, -4.65], [4.75, -4.6],
      [-4.8, -.1], [-1.55, -.2], [1.55, -.1], [4.75, -.15],
      [-4.7, 4.65], [-1.65, 4.7], [1.55, 4.65], [4.8, 4.65],
      [-3.9, -4.55], [3.9, -4.55], [-3.9, 4.55], [3.8, 4.55],
      [-8.5, -8.5], [-4.2, -8.5], [4.2, -8.5], [8.5, -8.5],
      [-8.5, 0], [8.5, 0], [-8.5, 8.5], [-4.2, 8.5], [4.2, 8.5], [8.5, 8.5]
    ];
    const dirtMaterial = material(0x493a2b, 1);
    const spots = spotPositions.map(([x, z], index) => {
      const patch = new THREE.Mesh(
        new THREE.SphereGeometry(.22 + (index % 3) * .045, 9, 6),
        dirtMaterial
      );
      patch.scale.set(1.35, .22, .9);
      patch.position.set(x, .04, z);
      patch.rotation.y = index * .71;
      patch.receiveShadow = true;
      scene.add(patch);
      return { x, z, cleaned: false, mesh: patch };
    });

    const state = {
      mode: 'ready',
      score: 0,
      cleaned: 0,
      timeLeft: RUN_SECONDS,
      elapsed: 0,
      player: { x: 0, z: 4.55 },
      target: null,
      keys: new Set(),
      lastFrame: 0,
    };
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    function updateHud() {
      $('score').textContent = `${state.score} лв.`;
      $('best').textContent = `${Math.max(best, state.score)} лв.`;
      $('timer').textContent = String(Math.ceil(Math.max(0, state.timeLeft)));
      $('streak-label').textContent = `Почистени петна: ${state.cleaned}`;
    }

    function resetRun() {
      state.score = 0;
      state.cleaned = 0;
      state.elapsed = 0;
      state.timeLeft = RUN_SECONDS;
      state.player = { x: 0, z: 4.55 };
      state.target = null;
      for (const spot of spots) {
        spot.cleaned = false;
        spot.mesh.visible = true;
      }
      cleaner.position.set(state.player.x, 0, state.player.z);
      cleaner.rotation.y = Math.PI;
      updateHud();
    }

    function startRun() {
      resetRun();
      state.mode = 'playing';
      $('pause').disabled = false;
      $('pause').textContent = 'Пауза';
      hideOverlay();
    }

    function pauseGame() {
      if (state.mode !== 'playing') return;
      state.mode = 'paused';
      state.target = null;
      $('pause').textContent = 'Продължи';
      showOverlay('Кратка почивка.', 'Магазинът ще те чака. Продължаваме ли?', 'Продължи', 'Нова смяна');
    }

    function resumeGame() {
      if (state.mode !== 'paused') return;
      state.mode = 'playing';
      $('pause').textContent = 'Пауза';
      hideOverlay();
    }

    function finishRun() {
      state.mode = 'over';
      state.target = null;
      saveBest(state.score);
      updateHud();
      $('pause').disabled = true;
      showOverlay('Смяната приключи.', `Почисти ${state.cleaned} петна и спечели ${state.score} лв.`, 'Нова смяна');
    }

    function togglePause() {
      if (state.mode === 'playing') pauseGame();
      else if (state.mode === 'paused') resumeGame();
    }

    function setTarget(event) {
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(floor, false)[0];
      if (hit && state.mode === 'playing') state.target = { x: hit.point.x, z: hit.point.z };
    }

    function updateRun(delta) {
      state.elapsed += delta;
      state.timeLeft = Math.max(0, RUN_SECONDS - state.elapsed);
      if (state.timeLeft <= 0) {
        finishRun();
        return;
      }

      const direction = {
        x: Number(state.keys.has('ArrowRight') || state.keys.has('KeyD')) - Number(state.keys.has('ArrowLeft') || state.keys.has('KeyA')),
        z: Number(state.keys.has('ArrowDown') || state.keys.has('KeyS')) - Number(state.keys.has('ArrowUp') || state.keys.has('KeyW')),
      };
      if (!direction.x && !direction.z && state.target) {
        const dx = state.target.x - state.player.x;
        const dz = state.target.z - state.player.z;
        if (Math.hypot(dx, dz) < .18) state.target = null;
        else {
          direction.x = dx;
          direction.z = dz;
        }
      }

      state.player = moveCleaner(state.player, direction, delta, shelves);
      cleaner.position.set(state.player.x, 0, state.player.z);
      if (direction.x || direction.z) cleaner.rotation.y = Math.atan2(direction.x, direction.z);

      const newlyCleaned = cleanNearbySpots(state.player, spots);
      if (newlyCleaned) {
        state.cleaned += newlyCleaned;
        state.score += newlyCleaned * 2;
        saveBest(state.score);
        for (const spot of spots) {
          if (spot.cleaned) spot.mesh.visible = false;
        }
      }
      updateHud();
    }

    function resize() {
      const width = board.clientWidth;
      const height = board.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    }
    resizeScene = resize;

    function updateCamera(delta) {
      const desiredPosition = new THREE.Vector3(
        cleaner.position.x,
        cleaner.position.y + 7,
        cleaner.position.z + 9
      );
      camera.position.lerp(desiredPosition, 1 - Math.exp(-delta * 5));
      camera.lookAt(
        cleaner.position.x,
        cleaner.position.y + .7,
        cleaner.position.z - 2
      );
    }

    function animate(timestamp) {
      const delta = state.lastFrame ? Math.min((timestamp - state.lastFrame) / 1000, .05) : 0;
      state.lastFrame = timestamp;
      if (state.mode === 'playing') updateRun(delta);
      brush.rotation.y += delta * (state.mode === 'playing' ? 12 : 2);
      updateCamera(delta);
      renderer.render(scene, camera);
      requestAnimationFrame(animate);
    }

    $('primary').addEventListener('click', () => {
      if (state.mode === 'paused') resumeGame();
      else startRun();
    });
    $('secondary').addEventListener('click', () => {
      if (state.mode === 'ready') {
        state.mode = 'guide';
        showOverlay('Как се играе.', 'Движи машината с WASD или стрелките. Натисни или докосни пода, за да зададеш посока. Премини с четката над петната — всяко носи 2 лв. Имаш 60 секунди.', 'Ясно, започваме', 'Назад');
      } else if (state.mode === 'guide') {
        state.mode = 'ready';
        showOverlay('Време е за почистване.', 'Почиствай малкия супермаркет преди края на смяната.', 'Да започнем', 'Как се играе');
      } else if (state.mode === 'paused') startRun();
    });
    $('pause').addEventListener('click', togglePause);
    $('restart').addEventListener('click', startRun);
    renderer.domElement.addEventListener('pointerdown', setTarget);
    renderer.domElement.addEventListener('pointermove', event => {
      if (event.buttons) setTarget(event);
    });
    window.addEventListener('keydown', event => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
      if (event.repeat && ['Escape', 'Space'].includes(event.code)) return;
      state.keys.add(event.code);
      if (event.code === 'Escape' || event.code === 'Space') togglePause();
    });
    window.addEventListener('keyup', event => state.keys.delete(event.code));
    window.addEventListener('blur', () => {
      state.keys.clear();
      if (state.mode === 'playing') pauseGame();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.mode === 'playing') pauseGame();
    });
    window.addEventListener('resize', resize);
    new ResizeObserver(resize).observe(board);
    updateHud();
    requestAnimationFrame(animate);
    window.nightShiftState = () => ({
      mode: state.mode,
      score: state.score,
      cleaned: state.cleaned,
      timeLeft: state.timeLeft,
      player: { ...state.player },
      dirt: spots.length,
    });
  }
}
