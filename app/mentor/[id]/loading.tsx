import { Loader2 } from "lucide-react"

export default function MentorProfileLoading() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col items-center justify-center px-4 py-24 lg:px-8">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-hidden />
      <p className="mt-4 text-sm text-muted-foreground">Loading profile…</p>
    </div>
  )
}
