import {
  CatmullRomCurve3,
  Color,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { SpaceStroke } from "../../core/space/strokes";

const AROUND = 8;

/** One line as a round tube with rounded ends. A line of one point is a ball. */
export function buildStrokeObject(stroke: SpaceStroke): Group {
  const group = new Group();
  const material = new MeshPhysicalMaterial({
    color: new Color(stroke.color),
    roughness: 0.4,
    clearcoat: 0.4,
    clearcoatRoughness: 0.3,
  });
  const radius = stroke.width / 2;
  const points: Vector3[] = [];
  for (let k = 0; k + 2 < stroke.points.length; k += 3) {
    points.push(
      new Vector3(
        stroke.points[k] as number,
        stroke.points[k + 1] as number,
        stroke.points[k + 2] as number,
      ),
    );
  }
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return group;

  const cap = new SphereGeometry(radius, AROUND, 6);
  for (const end of points.length > 1 ? [first, last] : [first]) {
    const ball = new Mesh(cap, material);
    ball.position.copy(end);
    ball.castShadow = true;
    group.add(ball);
  }
  if (points.length > 1) {
    const tube = new Mesh(
      new TubeGeometry(
        new CatmullRomCurve3(points),
        Math.max(1, (points.length - 1) * 2),
        radius,
        AROUND,
        false,
      ),
      material,
    );
    tube.castShadow = true;
    group.add(tube);
  }
  return group;
}

/** Frees what `buildStrokeObject` (or a group of its results) made. */
export function releaseStrokeObject(object: Group): void {
  const seen = new Set<unknown>();
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    for (const resource of [child.geometry, child.material]) {
      if (seen.has(resource)) continue;
      seen.add(resource);
      resource.dispose();
    }
  });
}

/** All the lines of a space work as one object. */
export function buildSpaceObject(strokes: readonly SpaceStroke[]): Group {
  const group = new Group();
  for (const stroke of strokes) group.add(buildStrokeObject(stroke));
  return group;
}
