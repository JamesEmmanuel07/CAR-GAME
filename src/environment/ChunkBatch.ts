import { BatchedMesh, Vector3, type BufferGeometry, type Material } from 'three'

/** One piece of scenery, from its most to its least detailed geometry. */
export interface Chunk {
  levels: BufferGeometry[]
  /** Always use the first level. */
  fixed?: boolean
}

interface Piece {
  instance: number
  geometries: number[]
  center: Vector3
  radius: number
  level: number
  fixed: boolean
  /** Distance to the camera. */
  away: number
}

/**
 * Draws many pieces of scenery with one material in one draw call. Pieces
 * outside the view are skipped, and each has its own level of detail.
 */
export class ChunkBatch {
  readonly mesh: BatchedMesh
  private readonly pieces: Piece[] = []
  private readonly distances: readonly number[]

  /** `distances` are where level 1, 2 and so on begin, in metres from the edge of a piece. */
  constructor(chunks: readonly Chunk[], material: Material, distances: readonly number[]) {
    this.distances = distances
    const all = chunks.flatMap((chunk) => chunk.levels)
    const vertices = all.reduce((sum, g) => sum + g.getAttribute('position').count, 0)
    const indices = all.reduce((sum, g) => sum + g.index!.count, 0)
    this.mesh = new BatchedMesh(chunks.length, vertices, indices, material)
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    for (const chunk of chunks) {
      const geometries = chunk.levels.map((geometry) => this.mesh.addGeometry(geometry))
      chunk.levels[0].computeBoundingSphere()
      const { center, radius } = chunk.levels[0].boundingSphere!
      this.pieces.push({
        instance: this.mesh.addInstance(geometries[0]),
        geometries: chunk.fixed ? [geometries[0]] : geometries,
        center: center.clone(),
        radius,
        level: 0,
        fixed: chunk.fixed ?? false,
        away: 0,
      })
    }
  }

  update(camera: Vector3) {
    for (const piece of this.pieces) {
      const distance = piece.center.distanceTo(camera) - piece.radius
      piece.away = distance
      let level = 0
      while (
        level < piece.geometries.length - 1 &&
        // A little overlap stops pieces from switching back and forth.
        distance > this.distances[level] * (piece.level > level ? 0.95 : 1.05)
      ) {
        level++
      }
      if (level === piece.level) continue
      piece.level = level
      this.mesh.setGeometryIdAt(piece.instance, piece.geometries[level])
    }
  }

  /**
   * Draws every piece in its simplest form, and leaves out those farther than
   * `range` from the camera of the last update. Mountains always stay. Reflections use this.
   */
  simplify(range: number) {
    for (const piece of this.pieces) {
      const { instance, geometries, level } = piece
      const last = geometries.length - 1
      if (level !== last) this.mesh.setGeometryIdAt(instance, geometries[last])
      if (piece.away > range && !piece.fixed) this.mesh.setVisibleAt(instance, false)
    }
  }

  /** Undoes `simplify`. */
  restore(range: number) {
    for (const piece of this.pieces) {
      const { instance, geometries, level } = piece
      if (level !== geometries.length - 1) this.mesh.setGeometryIdAt(instance, geometries[level])
      if (piece.away > range && !piece.fixed) this.mesh.setVisibleAt(instance, true)
    }
  }

  dispose() {
    this.mesh.dispose()
    ;(this.mesh.material as Material).dispose()
  }
}
