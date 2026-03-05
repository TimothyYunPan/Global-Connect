"use client"

import { useMemo, useOptimistic, useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { updateProfileAction, type ProfileUpdateInput } from "./actions"

interface ProfileFormProps {
  initialProfile: {
    fullName: string
    email: string
    bio: string
    preferredLanguage: "en" | "zh"
    pathwayOrigin: string
    pathwayDestination: string
    createdAt: string
  }
}

export function ProfileForm({ initialProfile }: ProfileFormProps) {
  const [profile, setProfile] = useState(initialProfile)
  const [isPending, startTransition] = useTransition()
  const [optimisticProfile, setOptimisticProfile] = useOptimistic(profile, (_state, next: typeof profile) => next)

  const memberSince = useMemo(() => {
    if (!optimisticProfile.createdAt) return "-"
    return new Date(optimisticProfile.createdAt).toLocaleDateString()
  }, [optimisticProfile.createdAt])

  const saveProfile = (next: typeof profile) => {
    const payload: ProfileUpdateInput = {
      fullName: next.fullName,
      bio: next.bio,
      preferredLanguage: next.preferredLanguage,
      pathwayOrigin: next.pathwayOrigin,
      pathwayDestination: next.pathwayDestination,
    }

    startTransition(async () => {
      setOptimisticProfile(next)
      try {
        await updateProfileAction(payload)
        setProfile(next)
        toast.success("Profile updated")
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to update profile")
      }
    })
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 lg:px-8">
      <Card className="border-border">
        <CardHeader>
          <CardTitle>Visual Identity</CardTitle>
          <CardDescription>Update your public profile details and language preference.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="full-name">Name</Label>
            <Input
              id="full-name"
              value={optimisticProfile.fullName}
              onChange={(e) => setProfile((prev) => ({ ...prev, fullName: e.target.value }))}
            />
          </div>
          <div>
            <Label htmlFor="bio">Bio</Label>
            <Textarea
              id="bio"
              value={optimisticProfile.bio}
              onChange={(e) => setProfile((prev) => ({ ...prev, bio: e.target.value }))}
              rows={4}
            />
          </div>
          <div>
            <Label htmlFor="language">Language</Label>
            <select
              id="language"
              className="mt-2 h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none"
              value={optimisticProfile.preferredLanguage}
              onChange={(e) =>
                setProfile((prev) => ({
                  ...prev,
                  preferredLanguage: e.target.value as "en" | "zh",
                }))
              }
            >
              <option value="en">English</option>
              <option value="zh">中文</option>
            </select>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardHeader>
          <CardTitle>Account Settings</CardTitle>
          <CardDescription>Read-only account identity details.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Email</Label>
            <Input value={optimisticProfile.email} disabled />
          </div>
          <div>
            <Label>Member since</Label>
            <Input value={memberSince} disabled />
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardHeader>
          <CardTitle>The Pathway</CardTitle>
          <CardDescription>Set your origin and destination countries.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="origin">Origin</Label>
            <Input
              id="origin"
              value={optimisticProfile.pathwayOrigin}
              onChange={(e) => setProfile((prev) => ({ ...prev, pathwayOrigin: e.target.value }))}
              placeholder="e.g. Taiwan"
            />
          </div>
          <div>
            <Label htmlFor="destination">Destination</Label>
            <Input
              id="destination"
              value={optimisticProfile.pathwayDestination}
              onChange={(e) => setProfile((prev) => ({ ...prev, pathwayDestination: e.target.value }))}
              placeholder="e.g. USA"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={() => saveProfile(profile)} disabled={isPending}>
          {isPending ? "Saving..." : "Save Profile"}
        </Button>
      </div>
    </div>
  )
}
