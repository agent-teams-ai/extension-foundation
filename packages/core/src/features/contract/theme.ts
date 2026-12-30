/** Non-CSS theme facts. Colors, spacing and fonts remain application CSS variables. */
export interface Theme {
  readonly dark: boolean
  readonly direction: "ltr" | "rtl"
  readonly language: string
  readonly reducedMotion: boolean
}
/** The eventual view owner supplies and closes subscriptions; no global theme or detector is created here. */
export interface ThemeSource {
  readonly read: () => Theme
  readonly watch: (listener: () => void) => () => void
}
