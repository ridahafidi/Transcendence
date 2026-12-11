const refreshInterval = 3_000

export function refreshWorkspaceData(load: (signal: AbortSignal) => Promise<void>) {
  const controller = new AbortController()
  let timer: number | undefined
  let loading = false

  async function refresh() {
    if (loading || controller.signal.aborted || document.hidden) return
    window.clearTimeout(timer)
    loading = true
    try {
      await load(controller.signal)
    } finally {
      loading = false
      if (!controller.signal.aborted) {
        timer = window.setTimeout(refresh, refreshInterval)
      }
    }
  }

  document.addEventListener('visibilitychange', refresh)
  void refresh()

  return () => {
    controller.abort()
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', refresh)
  }
}
