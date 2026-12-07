import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export interface BedSize {
  x: number
  y: number
  z: number
}

const MODEL_COLOR = 0x2563eb
const MODEL_COLOR_OVERFLOW = 0xdc7609

/** Returns false if this browser/device cannot create a WebGL context at all. */
export function isWebglSupported(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')),
    )
  } catch {
    return false
  }
}

/**
 * A small, self-contained three.js build-plate viewer. STL/3MF data is Z-up (as produced by
 * slicers); rather than remapping vertex coordinates (which risks mirroring winding order), the
 * camera's up vector is set to Z and only the grid helper is rotated into the XY plane.
 */
export class Viewer {
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private mesh: THREE.Mesh | null = null
  private grid: THREE.GridHelper
  private bed: BedSize
  private resizeObserver: ResizeObserver
  private container: HTMLElement
  private animationHandle = 0
  private lastBoundingSphere: THREE.Sphere | null = null
  /** Draw only when something changed: an idle viewer used to redraw 60 times a second and drain phones. */
  private needsRender = true

  constructor(container: HTMLElement, bed: BedSize) {
    this.container = container
    this.bed = bed

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0xf4f6f8)

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 10000)
    this.camera.up.set(0, 0, 1)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.minDistance = 1
    this.controls.maxDistance = 5000

    const ambient = new THREE.AmbientLight(0xffffff, 0.65)
    this.scene.add(ambient)
    const key = new THREE.DirectionalLight(0xffffff, 0.9)
    key.position.set(1, -1, 2)
    this.scene.add(key)
    const fill = new THREE.DirectionalLight(0xffffff, 0.35)
    fill.position.set(-1, 1, 1.5)
    this.scene.add(fill)

    const maxBed = Math.max(bed.x, bed.y)
    const divisions = Math.max(4, Math.round(maxBed / 20))
    this.grid = new THREE.GridHelper(maxBed, divisions, 0x94a3b8, 0xd4dae1)
    this.grid.rotation.x = Math.PI / 2
    this.grid.position.set(bed.x / 2, bed.y / 2, 0)
    this.scene.add(this.grid)

    this.resetView()

    this.resizeObserver = new ResizeObserver(() => this.handleResize())
    this.resizeObserver.observe(container)
    this.handleResize()

    this.animate()
  }

  private handleResize() {
    const width = this.container.clientWidth || 1
    const height = this.container.clientHeight || 1
    this.renderer.setSize(width, height)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.needsRender = true
  }

  private animate = () => {
    this.animationHandle = requestAnimationFrame(this.animate)
    // update() returns true while the camera is moving (dragging or easing to a stop).
    const moved = this.controls.update()
    if (moved || this.needsRender) {
      this.renderer.render(this.scene, this.camera)
      this.needsRender = false
    }
  }

  /** Loads a triangle soup (9 floats/triangle, mm), places it on the plate, and fits the camera. */
  setMesh(positions: Float32Array) {
    if (this.mesh) {
      this.scene.remove(this.mesh)
      this.mesh.geometry.dispose()
      ;(this.mesh.material as THREE.Material).dispose()
      this.mesh = null
    }
    if (positions.length === 0) return

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()

    const bbox = geometry.boundingBox!
    const min = bbox.min
    const center = new THREE.Vector3()
    bbox.getCenter(center)

    // Center the model over the plate in XY, and sit it on the plate (min Z = 0).
    geometry.translate(-center.x + this.bed.x / 2, -center.y + this.bed.y / 2, -min.z)

    const material = new THREE.MeshStandardMaterial({
      color: MODEL_COLOR,
      metalness: 0.05,
      roughness: 0.55,
      side: THREE.DoubleSide,
      flatShading: false,
    })
    this.mesh = new THREE.Mesh(geometry, material)
    this.scene.add(this.mesh)

    geometry.computeBoundingSphere()
    this.lastBoundingSphere = geometry.boundingSphere!.clone()
    this.fitCameraToObject()
    this.needsRender = true
  }

  setWireframe(enabled: boolean) {
    if (!this.mesh) return
    const material = this.mesh.material as THREE.MeshStandardMaterial
    material.wireframe = enabled
    this.needsRender = true
  }

  /** Tints the model to flag when it does not fit on the configured bed. */
  setFitsInBed(fits: boolean) {
    if (!this.mesh) return
    const material = this.mesh.material as THREE.MeshStandardMaterial
    material.color.set(fits ? MODEL_COLOR : MODEL_COLOR_OVERFLOW)
    this.needsRender = true
  }

  private fitCameraToObject() {
    const sphere = this.lastBoundingSphere
    const target = sphere ? sphere.center.clone() : new THREE.Vector3(this.bed.x / 2, this.bed.y / 2, 0)
    // Frame the model itself (with a little plate around it) so small parts aren't specks on a big bed.
    const radius = sphere ? Math.max(sphere.radius * 1.4, 20) : Math.max(this.bed.x, this.bed.y) / 2

    const fovRad = (this.camera.fov * Math.PI) / 180
    const distance = (radius / Math.sin(fovRad / 2)) * 1.25

    const dir = new THREE.Vector3(0.6, -1, 0.75).normalize()
    this.camera.position.copy(target.clone().add(dir.multiplyScalar(distance)))
    this.controls.target.copy(target)
    this.controls.update()
    this.needsRender = true
  }

  /** Resets to a default plate-overview angle (used on load and by the "reset view" button). */
  resetView() {
    if (this.mesh) {
      this.fitCameraToObject()
      return
    }
    const target = new THREE.Vector3(this.bed.x / 2, this.bed.y / 2, 0)
    const radius = Math.max(this.bed.x, this.bed.y, this.bed.z) * 0.9
    this.camera.position.set(target.x + radius * 0.6, target.y - radius, target.z + radius * 0.75)
    this.controls.target.copy(target)
    this.controls.update()
    this.needsRender = true
  }

  dispose() {
    cancelAnimationFrame(this.animationHandle)
    this.resizeObserver.disconnect()
    this.controls.dispose()
    if (this.mesh) {
      this.mesh.geometry.dispose()
      ;(this.mesh.material as THREE.Material).dispose()
    }
    this.grid.geometry.dispose()
    ;(this.grid.material as THREE.Material).dispose()
    this.renderer.dispose()
    // Browsers allow only a handful of live WebGL contexts; opening many orders used to exhaust them.
    this.renderer.forceContextLoss()
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement)
    }
  }
}
