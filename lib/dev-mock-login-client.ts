/** Browser-only helper for local dev mock sign-in. */
export async function runDevMockLogin(options?: { redirectTo?: string }): Promise<
  { ok: true; warning?: string } | { ok: false; error: string }
> {
  const res = await fetch("/api/dev/mock-login", { method: "POST" })
  const data = (await res.json().catch(() => ({}))) as { error?: string; warning?: string }
  if (!res.ok) {
    return { ok: false, error: data.error || "Dev mock login failed." }
  }
  const target = options?.redirectTo
  if (target) {
    window.location.assign(target)
  } else {
    window.location.reload()
  }
  return { ok: true, warning: data.warning }
}
