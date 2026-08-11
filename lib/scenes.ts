export type SceneId = 'tunis' | 'medina' | 'sea'

export const SCENES: { id: SceneId; labelAr: string; hintAr: string }[] = [
  { id: 'tunis', labelAr: 'تونس العاصمة', hintAr: 'سطوح ومآذن' },
  { id: 'medina', labelAr: 'المدينة', hintAr: 'قناطر ودار عربي' },
  { id: 'sea', labelAr: 'البحر', hintAr: 'سيدي بوسعيد' },
]

export const DEFAULT_SCENE: SceneId = 'tunis'

export function isSceneId(value: unknown): value is SceneId {
  return value === 'tunis' || value === 'medina' || value === 'sea'
}
