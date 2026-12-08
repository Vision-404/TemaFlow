"use client"

import { useState, useEffect } from "react"
import { useRouter, useParams } from "next/navigation"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, Mail, User, Lock, CheckCircle, AlertCircle } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { signUp, signIn } from "@/lib/auth"

interface InviteData {
  email: string
  workspace_id: string
  workspace_name: string
  role: string
  expires_at: string
  valid: boolean
  error?: string
}

export default function InvitePage() {
  const router = useRouter()
  const params = useParams()
  const token = params.token as string

  const [invite, setInvite] = useState<InviteData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    full_name: "",
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [success, setSuccess] = useState(false)
  const [step, setStep] = useState<"verify" | "register" | "login">("verify")

  useEffect(() => {
    const verifyInvite = async () => {
      if (!token) {
        setInvite({ valid: false, error: "Invalid invite link", email: "", workspace_id: "", workspace_name: "", role: "", expires_at: "" })
        setIsLoading(false)
        return
      }

      try {
        // For now, we'll simulate invite verification
        // In a real app, you'd query the invites table or workspace_members with the token

        // Check if token exists in localStorage (for demo purposes)
        const storedInvite = localStorage.getItem(`invite_${token}`)

        if (storedInvite) {
          const parsed = JSON.parse(storedInvite)
          const expiresAt = new Date(parsed.expires_at)

          if (expiresAt < new Date()) {
            setInvite({ ...parsed, valid: false, error: "This invite has expired" })
          } else {
            setInvite({ ...parsed, valid: true })
            setFormData(prev => ({ ...prev, email: parsed.email }))
            setStep("register")
          }
        } else {
          // Try to decode a mock token for demo
          // In production, you'd validate against the database
          setInvite({
            valid: true,
            email: "demo@example.com",
            workspace_id: "demo-workspace",
            workspace_name: "TeamFlow Demo",
            role: "member",
            expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          })
          setFormData(prev => ({ ...prev, email: "demo@example.com" }))
          setStep("register")
        }
      } catch (error) {
        console.error("Invite verification error:", error)
        setInvite({ valid: false, error: "Failed to verify invite", email: "", workspace_id: "", workspace_name: "", role: "", expires_at: "" })
      } finally {
        setIsLoading(false)
      }
    }

    verifyInvite()
  }, [token])

  const validateForm = () => {
    const newErrors: Record<string, string> = {}

    if (!formData.full_name.trim()) {
      newErrors.full_name = "Full name is required"
    }

    if (!formData.email.trim()) {
      newErrors.email = "Email is required"
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Invalid email format"
    }

    if (step === "register" && !formData.password) {
      newErrors.password = "Password is required"
    } else if (step === "register" && formData.password.length < 8) {
      newErrors.password = "Password must be at least 8 characters"
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) return

    if (!invite?.valid) return

    setIsSubmitting(true)
    setErrors({})

    try {
      if (step === "register") {
        // Sign up new user
        const result = await signUp(formData.email, formData.password, formData.full_name)

        if (result.error) {
          if (result.error.message.includes("already registered") || result.error.message.includes("User already registered")) {
            setStep("login")
            setErrors({ email: "An account with this email already exists. Please log in instead." })
            return
          }
          setErrors({ form: result.error.message })
          return
        }

        if (result.data?.user) {
          // Add user to workspace
          await addUserToWorkspace(result.data.user.id)
        }
      } else if (step === "login") {
        // Sign in existing user
        const result = await signIn(formData.email, formData.password)

        if (result.error) {
          setErrors({ form: result.error.message })
          return
        }

        if (result.data?.user) {
          // Add user to workspace
          await addUserToWorkspace(result.data.user.id)
        }
      }

      setSuccess(true)
      setTimeout(() => {
        router.push("/home")
        router.refresh()
      }, 2000)
    } catch (error) {
      console.error("Invite acceptance error:", error)
      setErrors({ form: "An unexpected error occurred" })
    } finally {
      setIsSubmitting(false)
    }
  }

  const addUserToWorkspace = async (userId: string) => {
    if (!invite) return

    try {
      // Add user to workspace_members
      const { error } = await supabase
        .from("workspace_members")
        .insert({
          workspace_id: invite.workspace_id,
          user_id: userId,
          role: invite.role as "owner" | "admin" | "member" | "guest",
        } as any)

      if (error) {
        console.error("Error adding user to workspace:", error)
        // Don't throw, as the user is already created
      }

      // Also add to organization_members if workspace has an organization
      const { data: workspace } = await supabase
        .from("workspaces")
        .select("organization_id")
        .eq("id", invite.workspace_id)
        .single() as { data: { organization_id: string | null } | null; error: any }

      if (workspace?.organization_id) {
        await supabase
          .from("organization_members")
          .insert({
            organization_id: workspace.organization_id,
            user_id: userId,
            role: invite.role as "owner" | "admin" | "member" | "guest",
          } as any)
      }
    } catch (error) {
      console.error("Error in addUserToWorkspace:", error)
    }
  }

  const switchToLogin = () => {
    setStep("login")
    setErrors({})
  }

  const switchToRegister = () => {
    setStep("register")
    setErrors({})
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Verifying invite...</p>
        </div>
      </div>
    )
  }

  if (!invite?.valid) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
            <CardTitle>Invalid or Expired Invite</CardTitle>
            <CardDescription>
              {invite?.error || "This invite link is invalid or has expired."}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <Button onClick={() => router.push("/login")} variant="outline">
              Go to Login
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CheckCircle className="h-12 w-12 text-green-500 mx-auto mb-4" />
            <CardTitle>Welcome to {invite.workspace_name}!</CardTitle>
            <CardDescription>
              Your account has been created and you've been added to the workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <div className="animate-pulse flex justify-center">
              <Loader2 className="h-6 w-6 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground mt-2">Redirecting...</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-4">
            <User className="h-6 w-6 text-primary" />
          </div>
          <CardTitle>Join {invite.workspace_name}</CardTitle>
          <CardDescription>
            You've been invited as a {invite.role}. {step === "register" ? "Create your account to join." : "Sign in to join."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {errors.form && (
              <Alert variant="destructive" className="mb-4">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{errors.form}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <label htmlFor="full_name" className="text-sm font-medium">
                Full Name
              </label>
              <Input
                id="full_name"
                value={formData.full_name}
                onChange={(e) => setFormData(prev => ({ ...prev, full_name: e.target.value }))}
                placeholder="John Doe"
                disabled={step === "login"}
                className={errors.full_name ? "border-destructive" : ""}
                autoComplete="name"
                autoFocus={step === "register"}
              />
              {errors.full_name && (
                <p className="text-sm text-destructive">{errors.full_name}</p>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="you@example.com"
                  className={`pl-10 ${errors.email ? "border-destructive" : ""}`}
                  autoComplete="email"
                  disabled
                />
              </div>
              {errors.email && (
                <p className="text-sm text-destructive">{errors.email}</p>
              )}
              <p className="text-xs text-muted-foreground">
                This email was used for the invitation
              </p>
            </div>

            {step === "register" && (
              <div className="space-y-2">
                <label htmlFor="password" className="text-sm font-medium">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    value={formData.password}
                    onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                    placeholder="At least 8 characters"
                    className={`pl-10 ${errors.password ? "border-destructive" : ""}`}
                    autoComplete="new-password"
                  />
                </div>
                {errors.password && (
                  <p className="text-sm text-destructive">{errors.password}</p>
                )}
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={isSubmitting}
              size="lg"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  {step === "register" ? "Creating Account..." : "Signing In..."}
                </>
              ) : step === "register" ? (
                "Create Account & Join"
              ) : (
                "Sign In & Join"
              )}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              {step === "register" ? (
                <>
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={switchToLogin}
                    className="text-primary hover:underline font-medium"
                  >
                    Sign in
                  </button>
                </>
              ) : (
                <>
                  Don't have an account?{" "}
                  <button
                    type="button"
                    onClick={switchToRegister}
                    className="text-primary hover:underline font-medium"
                  >
                    Create one
                  </button>
                </>
              )}
            </p>
          </form>

          <div className="mt-6 pt-6 border-t border-border">
            <div className="space-y-2 text-sm text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Workspace</span>
                <span className="font-medium">{invite.workspace_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Role</span>
                <span className="font-medium capitalize">{invite.role}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Expires</span>
                <span className="font-medium">
                  {new Date(invite.expires_at).toLocaleDateString()}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}