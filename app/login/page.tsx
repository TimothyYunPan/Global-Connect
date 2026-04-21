"use client"

import { Suspense, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Loader2, Linkedin, Mail } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createBrowserSupabaseClient } from "@/lib/supabase/client"

type OAuthProvider = "google" | "linkedin_oidc"

function LoginForm() {
  const searchParams = useSearchParams()
  const supabase = useMemo(() => createBrowserSupabaseClient(), [])
  const [isSignUp, setIsSignUp] = useState(false)
  const [email, setEmail] = useState("")
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null)
  const [magicLinkLoading, setMagicLinkLoading] = useState(false)

  const authError = searchParams.get("error")

  const handleOAuth = async (provider: OAuthProvider) => {
    setLoadingProvider(provider)
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      })
      if (error) {
        throw error
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to start OAuth sign-in."
      toast.error(message)
    } finally {
      setLoadingProvider(null)
    }
  }

  const handleMagicLink = async () => {
    if (!email.trim()) {
      toast.error("Please enter your email.")
      return
    }

    setMagicLinkLoading(true)
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          shouldCreateUser: isSignUp,
        },
      })
      if (error) {
        throw error
      }
      toast.success(
        isSignUp
          ? "Sign-up link sent. Please check your email."
          : "Sign-in link sent. Please check your email."
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to send magic link."
      toast.error(message)
    } finally {
      setMagicLinkLoading(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full max-w-6xl items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md border-border">
        <CardHeader className="space-y-2">
          <div className="rounded-lg border border-border p-1">
            <div className="grid grid-cols-2 rounded-md bg-secondary/60 p-0.5">
              <button
                type="button"
                onClick={() => setIsSignUp(false)}
                className={`rounded-md px-3 py-2 text-sm transition-colors ${!isSignUp ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                  }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => setIsSignUp(true)}
                className={`rounded-md px-3 py-2 text-sm transition-colors ${isSignUp ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                  }`}
              >
                Sign up
              </button>
            </div>
          </div>

          <CardTitle className="text-2xl">{isSignUp ? "Create account" : "Welcome back"}</CardTitle>
          <CardDescription>
            {isSignUp
              ? "Start with LinkedIn for trust, Google for speed, or email magic link."
              : "Continue with LinkedIn, Google, or email magic link."}
          </CardDescription>
          {authError && (
            <p className="text-xs text-destructive">
              Authentication callback failed. Please try again.
            </p>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            className="w-full justify-start gap-2"
            onClick={() => handleOAuth("linkedin_oidc")}
            disabled={loadingProvider !== null || magicLinkLoading}
          >
            {loadingProvider === "linkedin_oidc" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Linkedin className="h-4 w-4" />
            )}
            {isSignUp ? "Sign up with LinkedIn" : "Sign in with LinkedIn"}
          </Button>

          <Button
            variant="outline"
            className="w-full"
            onClick={() => handleOAuth("google")}
            disabled={loadingProvider !== null || magicLinkLoading}
          >
            {loadingProvider === "google" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            {isSignUp ? "Sign up with Google" : "Sign in with Google"}
          </Button>

          <div className="pt-2">
            <Label htmlFor="magic-email" className="text-xs text-muted-foreground">
              {isSignUp ? "Email Magic Link (Create Account)" : "Email Magic Link (Sign In)"}
            </Label>
            <div className="mt-2 flex gap-2">
              <Input
                id="magic-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loadingProvider !== null || magicLinkLoading}
              />
              <Button
                variant="outline"
                onClick={handleMagicLink}
                disabled={loadingProvider !== null || magicLinkLoading}
              >
                {magicLinkLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {isSignUp
                ? "We will collect profile details during onboarding after account creation."
                : "Use the email linked to your existing account."}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full max-w-6xl items-center justify-center px-4 py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-hidden />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
