/** Shared, mutable audio levels (0..1) updated every frame by the room; read by the 3D scene without React re-renders. */
export const levels = { patient: 0, examiner: 0, fps: [] as number[] }
