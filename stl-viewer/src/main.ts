import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

type ModelStatus = 'loading' | 'ready' | 'error';

type ScalePreset = 'original' | 'inchToMm' | 'mmToInch';

interface LoadedModel {
  id: string;
  name: string;
  size: number;
  status: ModelStatus;
  progress: number;
  mesh?: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  geometry?: THREE.BufferGeometry;
  material?: THREE.MeshStandardMaterial;
  color: THREE.Color;
  error?: string;
  scalePreset: ScalePreset;
}

const SCALE_PRESETS: Record<
  ScalePreset,
  { label: string; factor: number }
> = {
  original: { label: 'Original (1:1)', factor: 1 },
  inchToMm: { label: 'In → mm (×25.4)', factor: 25.4 },
  mmToInch: { label: 'mm → in (×0.03937)', factor: 1 / 25.4 },
};

const BACKGROUNDS = {
  dark: '#0f172a',
  light: '#f8fafc',
  transparent: '#000000',
} as const;

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
  throw new Error('App root not found');
}

app.innerHTML = `
  <div class="min-h-screen flex flex-col bg-gradient-to-br from-slate-950 via-slate-950 to-slate-900">
    <header class="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
      <div class="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 class="text-xl font-semibold text-slate-100 sm:text-2xl">STL Viewer</h1>
          <p class="text-sm text-slate-400">
            Upload ASCII or binary STL files, inspect them in 3D, and capture high-resolution screenshots.
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button id="screenshotBtn" class="toolbar-button inline-flex items-center gap-2 rounded-md border border-indigo-500/60 bg-indigo-600/80 px-3 py-2 text-sm font-medium text-white shadow hover:bg-indigo-500 transition">
            <svg aria-hidden="true" viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke-width="1.5">
              <path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" d="M3.5 7.5h3l1.2-2.4A1 1 0 0 1 8.6 4.5h6.8a1 1 0 0 1 .9.6l1.2 2.4h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-16a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Z"/>
              <circle stroke="currentColor" cx="12" cy="12.5" r="3.5" />
            </svg>
            Capture PNG
          </button>
          <button id="resetViewBtn" class="toolbar-button inline-flex items-center gap-2 rounded-md border border-slate-700 bg-slate-800/80 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 transition">
            Reset View
          </button>
        </div>
      </div>
      <div class="mx-auto max-w-7xl px-4 pb-4">
        <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div class="flex items-center gap-2 text-sm text-slate-300">
            <span class="font-medium text-slate-200">Mode</span>
            <button data-view-mode="solid" class="toolbar-button rounded-full border border-slate-700 px-3 py-1 text-xs font-medium uppercase tracking-wide text-slate-200 bg-slate-800/80 hover:bg-slate-700 transition">Solid</button>
            <button data-view-mode="wireframe" class="toolbar-button rounded-full border border-slate-700 px-3 py-1 text-xs font-medium uppercase tracking-wide text-slate-200 bg-slate-800/80 hover:bg-slate-700 transition">Wireframe</button>
          </div>
          <div class="flex items-center gap-2 text-sm text-slate-300">
            <label class="font-medium text-slate-200" for="backgroundSelect">Background</label>
            <select id="backgroundSelect" class="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500">
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="transparent">Transparent</option>
            </select>
          </div>
          <div class="flex items-center gap-2 text-sm text-slate-300">
            <label class="inline-flex items-center gap-2">
              <input id="gridToggle" type="checkbox" class="rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500" checked />
              <span>Grid Floor</span>
            </label>
            <label class="inline-flex items-center gap-2">
              <input id="axesToggle" type="checkbox" class="rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500" checked />
              <span>Axes</span>
            </label>
          </div>
          <div class="flex items-center gap-2 text-sm text-slate-300">
            <label class="font-medium text-slate-200" for="scalePresetSelect">Scale</label>
            <select id="scalePresetSelect" class="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500">
              <option value="original">Original (1:1)</option>
              <option value="inchToMm">In → mm (×25.4)</option>
              <option value="mmToInch">mm → in (×0.03937)</option>
            </select>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-sm text-slate-300">
            <span class="font-medium text-slate-200">Selected model</span>
            <button id="centerBtn" class="toolbar-button rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium uppercase tracking-wide text-slate-100 hover:bg-slate-700 transition">Auto-center</button>
            <button id="originBtn" class="toolbar-button rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium uppercase tracking-wide text-slate-100 hover:bg-slate-700 transition">Move to origin</button>
            <button id="orientBtn" class="toolbar-button rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium uppercase tracking-wide text-slate-100 hover:bg-slate-700 transition">Auto orient Z-up</button>
          </div>
        </div>
      </div>
    </header>
    <main class="flex flex-1 flex-col bg-slate-950/40 lg:flex-row">
      <aside class="border-b border-slate-800/60 bg-slate-950/80 p-4 lg:w-80 lg:border-b-0 lg:border-r">
        <div class="flex flex-col gap-4">
          <label class="flex flex-col gap-2 text-sm text-slate-300">
            <span class="font-medium text-slate-100">Add STL files</span>
            <input id="fileInput" type="file" accept=".stl" multiple class="block w-full cursor-pointer rounded-md border border-dashed border-slate-700 bg-slate-900/80 p-3 text-sm text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </label>
          <div id="dropZone" class="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-700 bg-slate-900/60 text-center text-slate-400 transition hover:border-indigo-500/70 hover:text-indigo-300">
            <span class="text-sm font-medium text-slate-200">Drag & drop STL files</span>
            <span class="text-xs text-slate-400">Supports multi-file uploads</span>
          </div>
          <div>
            <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-400">Files</h2>
            <div id="fileList" class="mt-3 space-y-3 text-sm text-slate-300"></div>
          </div>
        </div>
      </aside>
      <section class="relative flex-1">
        <div id="viewerHost" class="absolute inset-0"></div>
        <div id="dropOverlay" class="pointer-events-none absolute inset-0 hidden items-center justify-center bg-indigo-500/10 backdrop-blur-sm">
          <div class="rounded-lg border border-indigo-400/80 bg-slate-950/80 px-6 py-4 text-center text-indigo-200">
            <p class="text-lg font-medium">Drop STL files to load</p>
            <p class="text-sm text-indigo-300/80">Multi-file uploads supported</p>
          </div>
        </div>
        <div class="axes-overlay pointer-events-none absolute left-4 top-4 h-20 w-20 opacity-90"></div>
      </section>
    </main>
  </div>
`;

const fileInput = document.querySelector<HTMLInputElement>('#fileInput')!;
const dropZone = document.querySelector<HTMLDivElement>('#dropZone')!;
const fileList = document.querySelector<HTMLDivElement>('#fileList')!;
const dropOverlay = document.querySelector<HTMLDivElement>('#dropOverlay')!;
const screenshotBtn = document.querySelector<HTMLButtonElement>('#screenshotBtn')!;
const resetViewBtn = document.querySelector<HTMLButtonElement>('#resetViewBtn')!;
const viewModeButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-view-mode]')
);
const backgroundSelect = document.querySelector<HTMLSelectElement>('#backgroundSelect')!;
const gridToggle = document.querySelector<HTMLInputElement>('#gridToggle')!;
const axesToggle = document.querySelector<HTMLInputElement>('#axesToggle')!;
const scalePresetSelect =
  document.querySelector<HTMLSelectElement>('#scalePresetSelect')!;
const centerBtn = document.querySelector<HTMLButtonElement>('#centerBtn')!;
const originBtn = document.querySelector<HTMLButtonElement>('#originBtn')!;
const orientBtn = document.querySelector<HTMLButtonElement>('#orientBtn')!;
const viewerHost = document.querySelector<HTMLDivElement>('#viewerHost')!;
const axesHost = document.querySelector<HTMLDivElement>('.axes-overlay')!;

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
});
renderer.shadowMap.enabled = true;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.domElement.classList.add('viewer-canvas');
viewerHost.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(BACKGROUNDS.dark);

const camera = new THREE.PerspectiveCamera(
  60,
  1,
  0.1,
  2000
);
const defaultCameraPosition = new THREE.Vector3(160, 140, 160);
camera.position.copy(defaultCameraPosition);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.enablePan = true;
controls.panSpeed = 0.6;
controls.rotateSpeed = 0.7;
controls.zoomSpeed = 1.0;

const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);

const mainLight = new THREE.DirectionalLight(0xffffff, 1.1);
mainLight.position.set(120, 200, 160);
mainLight.castShadow = true;
scene.add(mainLight);

const fillLight = new THREE.DirectionalLight(0xaad8ff, 0.4);
fillLight.position.set(-100, 120, -80);
scene.add(fillLight);

const gridHelper = new THREE.GridHelper(400, 40, 0x3b82f6, 0x1e293b);
const gridMaterial = gridHelper.material as THREE.Material;
gridMaterial.opacity = 0.25;
gridMaterial.transparent = true;
scene.add(gridHelper);

const axesRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
axesRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
axesRenderer.setSize(100, 100);
axesRenderer.setClearColor(0x000000, 0);
axesHost.appendChild(axesRenderer.domElement);

const axesScene = new THREE.Scene();
const axesCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 10);
axesCamera.up = camera.up;
axesCamera.position.set(2, 2, 2);
const axesHelper = new THREE.AxesHelper(1.8);
axesScene.add(axesHelper);

const loader = new STLLoader();

const state: {
  models: LoadedModel[];
  selectedModelId: string | null;
  viewMode: 'solid' | 'wireframe';
  background: keyof typeof BACKGROUNDS;
} = {
  models: [],
  selectedModelId: null,
  viewMode: 'solid',
  background: 'dark',
};

const randomPalette = [
  '#60a5fa',
  '#34d399',
  '#f472b6',
  '#f97316',
  '#c084fc',
  '#facc15',
];
let paletteIndex = 0;

function nextColor() {
  const color = randomPalette[paletteIndex % randomPalette.length];
  paletteIndex += 1;
  return new THREE.Color(color);
}

function formatBytes(bytes: number) {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  return `${value.toFixed(value >= 10 || exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

function renderModelList() {
  if (!state.models.length) {
    fileList.innerHTML = `
      <div class="rounded-lg border border-dashed border-slate-800 bg-slate-900/50 p-4 text-center text-slate-500">
        No files yet. Drag & drop STL files to start.
      </div>
    `;
    [centerBtn, originBtn, orientBtn, scalePresetSelect].forEach((btn) =>
      btn.setAttribute('disabled', 'true')
    );
    scalePresetSelect.value = 'original';
    return;
  }

  fileList.innerHTML = state.models
    .map((model) => {
      const isSelected = state.selectedModelId === model.id;
      const statusText =
        model.status === 'loading'
          ? `Loading… ${Math.floor(model.progress * 100)}%`
          : model.status === 'ready'
          ? `Ready · ${SCALE_PRESETS[model.scalePreset].label}`
          : `Error · ${model.error ?? 'Unable to load'}`;
      const badgeClass =
        model.status === 'ready'
          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-400/40'
          : model.status === 'loading'
          ? 'bg-indigo-500/10 text-indigo-300 border-indigo-400/40'
          : 'bg-rose-500/10 text-rose-300 border-rose-400/40';

      return `
        <div data-id="${model.id}" class="group rounded-lg border ${
          isSelected ? 'border-indigo-400/70' : 'border-slate-800'
        } bg-slate-900/60 transition hover:border-indigo-400/70">
          <button data-action="select" class="flex w-full items-start gap-3 px-3 py-3 text-left">
            <span class="mt-1 flex h-3 w-3 flex-shrink-0 rounded-full" style="background:${model.color.getStyle()}"></span>
            <span class="flex-1">
              <span class="flex items-center justify-between gap-2">
                <span class="truncate text-sm font-medium text-slate-100">${model.name}</span>
                <span class="text-xs text-slate-500">${formatBytes(model.size)}</span>
              </span>
              <span class="mt-1 inline-flex items-center gap-2 rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeClass}">
                ${statusText}
              </span>
              ${
                model.status === 'loading'
                  ? `<div class="mt-2 h-1 w-full overflow-hidden rounded bg-slate-800">
                      <div class="h-full rounded bg-indigo-500 transition-all" style="width:${Math.max(
                        model.progress * 100,
                        8
                      )}%"></div>
                    </div>`
                  : ''
              }
            </span>
          </button>
          <div class="flex items-center justify-between border-t border-slate-800/80 px-3 py-2 text-xs text-slate-400">
            <button data-action="remove" class="text-rose-300 transition hover:text-rose-200">Remove</button>
            <span>${model.status === 'ready' ? 'Select to transform' : ''}</span>
          </div>
        </div>
      `;
    })
    .join('');

  const selectionButtons = Array.from(
    fileList.querySelectorAll<HTMLButtonElement>('button[data-action="select"]')
  );
  const removeButtons = Array.from(
    fileList.querySelectorAll<HTMLButtonElement>('button[data-action="remove"]')
  );

  selectionButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const parent = button.closest('[data-id]');
      if (!parent) return;
      const id = parent.getAttribute('data-id');
      if (!id) return;
      const model = state.models.find((m) => m.id === id);
      if (!model || model.status !== 'ready') return;
      state.selectedModelId = id;
      scalePresetSelect.value = model.scalePreset;
      focusOnModel(model.mesh!);
      renderModelList();
      enableTransformButtons(true);
    });
  });

  removeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const parent = button.closest('[data-id]');
      if (!parent) return;
      const id = parent.getAttribute('data-id');
      if (!id) return;
      removeModel(id);
    });
  });

  const selectedModel = getSelectedModel();
  if (selectedModel) {
    scalePresetSelect.value = selectedModel.scalePreset;
  } else {
    scalePresetSelect.value = 'original';
  }

  const hasReadyModel = state.models.some((model) => model.status === 'ready');
  enableTransformButtons(hasReadyModel && Boolean(selectedModel));
}

function enableTransformButtons(enabled: boolean) {
  const targets = [centerBtn, originBtn, orientBtn, scalePresetSelect];
  targets.forEach((btn) => {
    if (enabled) {
      btn.removeAttribute('disabled');
    } else {
      btn.setAttribute('disabled', 'true');
    }
  });
}

function updateRendererSize() {
  const { clientWidth, clientHeight } = viewerHost;
  renderer.setSize(clientWidth, clientHeight, false);
  camera.aspect = clientWidth / clientHeight;
  camera.updateProjectionMatrix();
}

const resizeObserver = new ResizeObserver(() => {
  updateRendererSize();
});
resizeObserver.observe(viewerHost);

window.addEventListener('resize', updateRendererSize);
updateRendererSize();

function handleFiles(files: FileList | File[]) {
  const candidates = Array.from(files).filter((file) =>
    file.name.toLowerCase().endsWith('.stl')
  );
  if (!candidates.length) return;

  dropOverlay.classList.add('hidden');

  candidates.forEach((file) => {
    const id = crypto.randomUUID();
    const color = nextColor();
    const model: LoadedModel = {
      id,
      name: file.name,
      size: file.size,
      status: 'loading',
      progress: 0,
      color,
      scalePreset: 'original',
    };
    state.models.push(model);
    renderModelList();

    const reader = new FileReader();

    reader.onprogress = (event) => {
      if (event.lengthComputable) {
        model.progress = event.loaded / event.total;
        renderModelList();
      }
    };

    reader.onerror = () => {
      model.status = 'error';
      model.error = reader.error?.message ?? 'Failed to read file';
      renderModelList();
    };

    reader.onload = () => {
      try {
        const arrayBuffer = reader.result as ArrayBuffer;
        const geometry = loader.parse(arrayBuffer);
        geometry.computeVertexNormals();
        geometry.computeBoundingBox();

        const material = new THREE.MeshStandardMaterial({
          color,
          metalness: 0.05,
          roughness: 0.75,
          wireframe: state.viewMode === 'wireframe',
          flatShading: false,
        });

        const mesh = new THREE.Mesh(geometry, material);
        mesh.userData.modelId = id;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        scene.add(mesh);

        model.mesh = mesh;
        model.geometry = geometry;
        model.material = material;
        model.status = 'ready';
        model.progress = 1;
        state.selectedModelId = id;

        applyScalePreset(model, model.scalePreset);
        autoCenterModel(model);
        focusOnModel(mesh);
        renderModelList();
      } catch (error) {
        console.error(error);
        model.status = 'error';
        model.error = error instanceof Error ? error.message : 'Failed to parse STL';
        renderModelList();
      }
    };

    reader.readAsArrayBuffer(file);
  });
}

function removeModel(id: string) {
  const index = state.models.findIndex((model) => model.id === id);
  if (index === -1) return;
  const [model] = state.models.splice(index, 1);
  if (model.mesh) {
    scene.remove(model.mesh);
    model.geometry?.dispose();
    model.material?.dispose();
  }
  if (state.selectedModelId === id) {
    const nextReady = state.models.find((candidate) => candidate.status === 'ready');
    state.selectedModelId = nextReady?.id ?? null;
  }
  renderModelList();
}

function focusOnModel(mesh: THREE.Mesh) {
  const boundingSphere = mesh.geometry.boundingSphere ?? (() => {
    mesh.geometry.computeBoundingSphere();
    return mesh.geometry.boundingSphere!;
  })();

  const center = boundingSphere.center.clone();
  const radius = Math.max(boundingSphere.radius, 1);
  const offset = radius * 2.8;

  const direction = new THREE.Vector3(1, 1, 1).normalize();
  const newPosition = center.clone().add(direction.multiplyScalar(offset));

  camera.position.copy(newPosition);
  controls.target.copy(center);
  camera.near = Math.max(radius / 100, 0.01);
  camera.far = Math.max(radius * 20, offset * 4);
  camera.updateProjectionMatrix();
  controls.update();
}

function autoCenterModel(model: LoadedModel) {
  if (!model.mesh) return;
  const geometry = model.mesh.geometry;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) return;
  const center = box.getCenter(new THREE.Vector3());
  geometry.translate(-center.x, -center.y, -center.z);
  model.mesh.position.set(0, 0, 0);
  geometry.computeBoundingSphere();
}

function moveModelToOrigin(model: LoadedModel) {
  if (!model.mesh) return;
  model.mesh.position.set(0, 0, 0);
  controls.target.set(0, 0, 0);
  controls.update();
}

function orientModelZUp(model: LoadedModel) {
  if (!model.mesh) return;
  model.mesh.rotation.set(0, 0, 0);
  model.mesh.rotateX(-Math.PI / 2);
  model.mesh.geometry.computeBoundingSphere();
  focusOnModel(model.mesh);
}

function applyScalePreset(model: LoadedModel, preset: ScalePreset) {
  if (!model.mesh) return;
  const factor = SCALE_PRESETS[preset].factor;
  model.mesh.scale.setScalar(factor);
  model.scalePreset = preset;
  model.mesh.updateMatrix();
  model.mesh.geometry.computeBoundingSphere();
}

function getSelectedModel(): LoadedModel | null {
  if (!state.selectedModelId) return null;
  const model = state.models.find(
    (candidate) => candidate.id === state.selectedModelId
  );
  return model?.status === 'ready' ? model : null;
}

function setBackground(background: keyof typeof BACKGROUNDS) {
  state.background = background;
  const clearColor = new THREE.Color(BACKGROUNDS[background]);
  const alpha = background === 'transparent' ? 0 : 1;
  renderer.setClearColor(clearColor, alpha);
  scene.background = alpha === 0 ? null : clearColor;
  document.body.classList.toggle('bg-slate-50', background === 'light');
}

function setViewMode(mode: 'solid' | 'wireframe') {
  state.viewMode = mode;
  viewModeButtons.forEach((button) => {
    if (button.dataset.viewMode === mode) {
      button.classList.add('bg-indigo-600/80', 'border-indigo-500/70', 'text-white');
    } else {
      button.classList.remove('bg-indigo-600/80', 'border-indigo-500/70', 'text-white');
    }
  });

  state.models.forEach((model) => {
    if (model.material) {
      model.material.wireframe = mode === 'wireframe';
      model.material.needsUpdate = true;
    }
  });
}

viewModeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const mode = button.dataset.viewMode === 'wireframe' ? 'wireframe' : 'solid';
    setViewMode(mode);
  });
});

backgroundSelect.addEventListener('change', () => {
  const value = backgroundSelect.value as keyof typeof BACKGROUNDS;
  setBackground(value);
});

gridToggle.addEventListener('change', () => {
  gridHelper.visible = gridToggle.checked;
});

axesToggle.addEventListener('change', () => {
  axesHost.classList.toggle('hidden', !axesToggle.checked);
});

scalePresetSelect.addEventListener('change', () => {
  const model = getSelectedModel();
  if (!model) return;
  const preset = scalePresetSelect.value as ScalePreset;
  applyScalePreset(model, preset);
  focusOnModel(model.mesh!);
  renderModelList();
});

centerBtn.addEventListener('click', () => {
  const model = getSelectedModel();
  if (!model) return;
  autoCenterModel(model);
  focusOnModel(model.mesh!);
  renderModelList();
});

originBtn.addEventListener('click', () => {
  const model = getSelectedModel();
  if (!model) return;
  moveModelToOrigin(model);
  renderModelList();
});

orientBtn.addEventListener('click', () => {
  const model = getSelectedModel();
  if (!model) return;
  orientModelZUp(model);
  renderModelList();
});

fileInput.addEventListener('change', (event) => {
  const target = event.target as HTMLInputElement;
  if (target.files) {
    handleFiles(target.files);
    target.value = '';
  }
});

dropZone.addEventListener('click', () => {
  fileInput.click();
});

function isFileDrag(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

function showDropHint() {
  dropOverlay.classList.remove('hidden');
  dropOverlay.classList.add('flex');
  dropZone.classList.add('drop-active');
}

function hideDropHint() {
  dropOverlay.classList.add('hidden');
  dropOverlay.classList.remove('flex');
  dropZone.classList.remove('drop-active');
}

document.addEventListener('dragenter', (event) => {
  if (!(event instanceof DragEvent) || !isFileDrag(event)) return;
  event.preventDefault();
  showDropHint();
});

document.addEventListener('dragover', (event) => {
  if (!(event instanceof DragEvent) || !isFileDrag(event)) return;
  event.preventDefault();
  showDropHint();
});

document.addEventListener('dragleave', (event) => {
  if (!(event instanceof DragEvent)) return;
  if (
    event.target === document ||
    (event instanceof DragEvent &&
      event.relatedTarget === null &&
      !viewerHost.contains(event.target as Node))
  ) {
    hideDropHint();
  }
});

document.addEventListener('drop', (event) => {
  if (!(event instanceof DragEvent)) return;
  event.preventDefault();
  hideDropHint();
  if (event.dataTransfer?.files) {
    handleFiles(event.dataTransfer.files);
  }
});

document.addEventListener('dragend', () => {
  hideDropHint();
});

screenshotBtn.addEventListener('click', () => {
  renderer.render(scene, camera);
  renderer.domElement.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const activeModel = getSelectedModel();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    link.download = `${activeModel?.name ?? 'scene'}-${timestamp}.png`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
});

resetViewBtn.addEventListener('click', () => {
  controls.target.set(0, 0, 0);
  camera.position.copy(defaultCameraPosition);
  camera.up.set(0, 1, 0);
  controls.update();
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
  axesHelper.quaternion.copy(camera.quaternion).invert();
  axesRenderer.render(axesScene, axesCamera);
}

renderModelList();
setBackground('dark');
setViewMode('solid');
axesHelper.quaternion.copy(camera.quaternion);
animate();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((error) => console.warn('Service worker registration failed', error));
  });
}
