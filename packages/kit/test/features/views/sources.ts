export const component = {
  "view.tsx": `
    import { Stack, Text } from "@extension-foundation/core/ui/react"
    import { useState } from "react"
    import styles from "./view.module.css"
    export default function View({ ctx }: { ctx: { name: string } }) {
      const [count, setCount] = useState(0)
      return <Stack>
        <p className={styles.title} id="title">{ctx.name}</p>
        <button id="more" onClick={() => setCount(count + 1)}>{count}</button>
        <Text>shared text</Text>
      </Stack>
    }`,
  "view.module.css": `
    .title { color: rgb(1, 2, 3); animation: spin 1s linear infinite }
    @keyframes spin { to { rotate: 1turn } }`,
}

export const mounted = {
  "view.ts": `export function mount(element: HTMLElement): () => void {
    element.textContent = "mounted by hand"
    return () => { element.textContent = "" }
  }`,
}
