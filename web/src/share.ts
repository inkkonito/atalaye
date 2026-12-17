import { ref } from 'vue'

/** The phone's share sheet, or the link in the clipboard. `copied` is true for a moment after a copy. */
export function useShare() {
  const copied = ref(false)
  async function share() {
    const url = location.href
    if ('share' in navigator && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title: document.title, url }).catch(() => undefined) // closed without sharing
      return
    }
    await navigator.clipboard.writeText(url)
    copied.value = true
    setTimeout(() => { copied.value = false }, 3000)
  }
  return { copied, share }
}
