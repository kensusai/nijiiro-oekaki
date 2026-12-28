import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Mesh,
  MeshPhysicalMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type WebGLRenderer,
} from "three";
import type { SolidMesh } from "../../core/solid/solid";

/** "glossy" looks like a shiny balloon; "baked" looks like a biscuit with the drawing as icing. */
export type SolidFinish = "glossy" | "baked";

export type SolidObject = Mesh<BufferGeometry, MeshPhysicalMaterial[]>;

export type SolidKit = {
  /**
   * Makes the 3D object for a solid.
   * @param paper The drawing; it is laid over the solid. Undrawn areas take the finish's base colour.
   * @param skinSize Side of the texture in pixels. Defaults to the paper's size.
   */
  build: (
    mesh: SolidMesh,
    paper: HTMLCanvasElement,
    finish: SolidFinish,
    skinSize?: number,
  ) => SolidObject;
  /** Frees the GPU resources of an object made by `build`. */
  release: (solid: SolidObject) => void;
  dispose: () => void;
};

/** Biscuit dough colours: the base, lighter and darker patches, the baked edge, the underside. */
const BISCUIT_BASE = "#d49a52";
const BISCUIT_LIGHT = "#e9bd7a";
const BISCUIT_DARK = "#a9682c";
const BISCUIT_EDGE = "#a8672e";
const BISCUIT_BACK = "#b9793a";

/** Builds solids for one renderer; the looks are shared by every screen that shows them. */
export function createSolidKit(renderer: WebGLRenderer): SolidKit {
  const crumbTexture = new CanvasTexture(drawCrumbs());
  crumbTexture.wrapS = RepeatWrapping;
  crumbTexture.wrapT = RepeatWrapping;
  crumbTexture.repeat.set(5, 5);

  return {
    build: (mesh, paper, finish, skinSize = paper.width) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(mesh.positions, 3));
      geometry.setAttribute("uv", new BufferAttribute(mesh.uvs, 2));
      geometry.setIndex(new BufferAttribute(mesh.indices, 1));
      geometry.addGroup(0, mesh.frontIndexCount, 0);
      geometry.addGroup(
        mesh.frontIndexCount,
        mesh.indices.length - mesh.frontIndexCount,
        1,
      );
      geometry.computeVertexNormals();
      if (finish === "baked") {
        // Bake the edges darker: tint each vertex from the edge colour to no tint.
        const edge = new Color(BISCUIT_EDGE);
        const tint = new Float32Array(mesh.edgeFade.length * 3);
        for (let v = 0; v < mesh.edgeFade.length; v++) {
          const fade = mesh.edgeFade[v] as number;
          const ease = fade * fade * (3 - 2 * fade);
          tint[v * 3] = edge.r + (1 - edge.r) * ease;
          tint[v * 3 + 1] = edge.g + (1 - edge.g) * ease;
          tint[v * 3 + 2] = edge.b + (1 - edge.b) * ease;
        }
        geometry.setAttribute("color", new BufferAttribute(tint, 3));
      }

      // Undrawn paper is transparent; lay the drawing on the finish's base colour.
      const skin = document.createElement("canvas");
      skin.width = skinSize;
      skin.height = skinSize;
      const context = skin.getContext("2d");
      if (context) {
        if (finish === "baked") {
          paintDough(context, skin.width);
        } else {
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, skin.width, skin.height);
        }
        context.drawImage(paper, 0, 0, skin.width, skin.height);
      }
      const texture = new CanvasTexture(skin);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

      const front =
        finish === "baked"
          ? new MeshPhysicalMaterial({
              map: texture,
              roughness: 0.9,
              bumpMap: crumbTexture,
              bumpScale: 1.6,
              vertexColors: true,
            })
          : new MeshPhysicalMaterial({
              map: texture,
              roughness: 0.38,
              clearcoat: 0.6,
              clearcoatRoughness: 0.25,
            });
      // A biscuit's underside is plain; a balloon shows the drawing on both sides.
      const back =
        finish === "baked"
          ? new MeshPhysicalMaterial({
              color: new Color(BISCUIT_BACK),
              roughness: 0.95,
              bumpMap: crumbTexture,
              bumpScale: 1.6,
              vertexColors: true,
            })
          : front.clone();

      const solid: SolidObject = new Mesh(geometry, [front, back]);
      solid.castShadow = true;
      return solid;
    },
    release: (solid) => {
      solid.geometry.dispose();
      for (const material of solid.material) {
        material.map?.dispose();
        material.dispose();
      }
    },
    dispose: () => crumbTexture.dispose(),
  };
}

/**
 * Paints biscuit dough: a brown base with soft lighter and darker patches and small dark
 * specks, so undrawn areas read as baked dough in several shades of brown.
 */
function paintDough(context: CanvasRenderingContext2D, size: number): void {
  context.fillStyle = BISCUIT_BASE;
  context.fillRect(0, 0, size, size);
  for (let k = 0; k < 90; k++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = size * (0.04 + Math.random() * 0.1);
    const patch = context.createRadialGradient(x, y, 0, x, y, radius);
    const shade = k % 2 === 0 ? BISCUIT_LIGHT : BISCUIT_DARK;
    patch.addColorStop(0, `${shade}99`);
    patch.addColorStop(1, `${shade}00`);
    context.fillStyle = patch;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  context.fillStyle = `${BISCUIT_EDGE}b3`;
  for (let k = 0; k < 260; k++) {
    const dot = size * (0.002 + Math.random() * 0.004);
    context.beginPath();
    context.arc(
      Math.random() * size,
      Math.random() * size,
      dot,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
}

/** Fine grey speckles used as a bump map, so a biscuit surface looks crumbly rather than smooth. */
function drawCrumbs(): HTMLCanvasElement {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  context.fillStyle = "#808080";
  context.fillRect(0, 0, size, size);
  for (let k = 0; k < 900; k++) {
    const shade = 90 + Math.floor(Math.random() * 110);
    context.fillStyle = `rgb(${shade},${shade},${shade})`;
    const dot = 1 + Math.random() * 2.5;
    context.fillRect(Math.random() * size, Math.random() * size, dot, dot);
  }
  return canvas;
}
