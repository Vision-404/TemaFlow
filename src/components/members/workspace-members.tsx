"use client"

import { useState, useEffect } from "react"
import { Shield, UserMinus, Crown, Star, UserPlus, Mail, X, Loader2 } from "lucide-react"
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { supabase } from "@/lib/supabase"
import { useUser } from "@/hooks/use-user"

interface Member {
  id: string
  full_name: string | null
  email: string
  avatar_url: string | null
  role: "owner" | "admin" | "member" | "guest"
  joined_at: string
}

interface WorkspaceMembersProps {
  workspaceId: string
  currentUserId: string
}

const roleConfig = {
  owner: { label: "Owner", icon: Crown, color: "purple" },
  admin: { label: "Admin", icon: Shield, color: "blue" },
  member: { label: "Member", icon: Shield, color: "green" },
  guest: { label: "Guest", icon: Star, color: "gray" },
}

export function WorkspaceMembers({ workspaceId, currentUserId }: WorkspaceMembersProps) {
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false)
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteForm, setInviteForm] = useState({
    email: "",
    role: "member",
  })
  const [inviteErrors, setInviteErrors] = useState<Record<string, string>>({})
  const [inviteSuccess, setInviteSuccess] = useState(false)
  const [inviteLink, setInviteLink] = useState("")
  const { user } = useUser()

  useEffect(() => {
    const fetchMembers = async () => {
      setLoading(true)
      try {
        const { data: workspaceMembers, error: wmError } = await supabase
          .from("workspace_members")
          .select("*")
          .eq("workspace_id", workspaceId)

        if (wmError) throw wmError

        if (!workspaceMembers || workspaceMembers.length === 0) {
          setMembers([])
          setLoading(false)
          return
        }

        const userIds = workspaceMembers.map((m: any) => m.user_id)

        const { data: users, error: uError } = await supabase
          .from("users")
          .select("id, full_name, email, avatar_url")
          .in("id", userIds)

        if (uError) throw uError

        const combinedMembers: Member[] = (users || []).map((usr: any) => {
          const wm = workspaceMembers.find((m: any) => m.user_id === usr.id)
          return {
            id: usr.id,
            full_name: usr.full_name,
            email: usr.email,
            avatar_url: usr.avatar_url,
            role: (wm as { role: Member["role"] } | undefined)?.role || "member",
            joined_at: (wm as { joined_at: string } | undefined)?.joined_at || new Date().toISOString(),
          }
        })

        setMembers(combinedMembers)
      } catch (error) {
        console.error("Error fetching workspace members:", error)
      } finally {
        setLoading(false)
      }
    }

    fetchMembers()
  }, [workspaceId])

  const handleRemoveMember = async (userId: string) => {
    if (userId === currentUserId) return

    try {
      const { error } = await supabase
        .from("workspace_members")
        .delete()
        .eq("workspace_id", workspaceId)
        .eq("user_id", userId)

      if (error) throw error
      setMembers((prev) => prev.filter((m) => m.id !== userId))
    } catch (error) {
      console.error("Error removing member:", error)
    }
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    setInviteLoading(true)
    setInviteErrors({})

    if (!inviteForm.email.trim()) {
      setInviteErrors({ email: "Email is required" })
      setInviteLoading(false)
      return
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteForm.email)) {
      setInviteErrors({ email: "Invalid email format" })
      setInviteLoading(false)
      return
    }

    try {
      const response = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          email: inviteForm.email,
          role: inviteForm.role,
          expires_in_days: 7,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        setInviteErrors({ form: data.error || "Failed to create invite" })
        return
      }

      setInviteSuccess(true)
      setInviteLink(data.invite.invite_link)
      setInviteForm({ email: "", role: "member" })
    } catch (error) {
      console.error("Invite error:", error)
      setInviteErrors({ form: "An unexpected error occurred" })
    } finally {
      setInviteLoading(false)
    }
  }

  const copyInviteLink = async () => {
    await navigator.clipboard.writeText(inviteLink)
  }

  const filteredMembers = members.filter(
    (m) =>
      m.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      m.email.toLowerCase().includes(search.toLowerCase())
  )

  const currentMember = members.find((m) => m.id === currentUserId)
  const isMemberAdmin = currentMember?.role === "admin" || currentMember?.role === "owner"

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Workspace Members</h2>
          <p className="text-muted-foreground">
            Manage members and their roles in this workspace.
          </p>
        </div>
        <Dialog open={inviteDialogOpen} onOpenChange={setInviteDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <UserPlus className="h-4 w-4 mr-2" />
              Invite Member
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Invite Team Member</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleInvite} className="space-y-4">
              {inviteErrors.form && (
                <div className="text-sm text-destructive" role="alert">
                  {inviteErrors.form}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="invite-email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="invite-email"
                    type="email"
                    value={inviteForm.email}
                    onChange={(e) => setInviteForm(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="colleague@company.com"
                    className="pl-10"
                    disabled={inviteLoading}
                  />
                </div>
                {inviteErrors.email && (
                  <p className="text-sm text-destructive">{inviteErrors.email}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="invite-role">Role</Label>
                <Select
                  value={inviteForm.role}
                  onValueChange={(value) => setInviteForm(prev => ({ ...prev, role: value as "owner" | "admin" | "member" | "guest" }))}
                  disabled={inviteLoading}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">Member</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="guest">Guest</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {inviteSuccess && (
                <div className="space-y-3 p-4 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-sm font-medium text-green-800">Invite created successfully!</p>
                  <div className="flex gap-2">
                    <Input
                      value={inviteLink}
                      readOnly
                      className="flex-1 text-sm"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={copyInviteLink}
                    >
                      Copy
                    </Button>
                  </div>
                  <p className="text-xs text-green-700">
                    Share this link with the invited member. It expires in 7 days.
                  </p>
                </div>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => {
                  setInviteDialogOpen(false)
                  setInviteSuccess(false)
                  setInviteLink("")
                }}>
                  Cancel
                </Button>
                <Button type="submit" disabled={inviteLoading}>
                  {inviteLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Sending...
                    </>
                  ) : (
                    "Send Invite"
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Input
        type="text"
        placeholder="Search members..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full max-w-md"
      />

      {loading ? (
        <div className="text-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto mb-2" />
          <p className="text-muted-foreground">Loading members...</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredMembers.map((member) => {
            const RoleIcon = roleConfig[member.role].icon
            const roleColor = roleConfig[member.role].color

            return (
              <div
                key={member.id}
                className="flex items-center justify-between p-3 border rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={member.avatar_url || ""} alt={member.full_name || ""} />
                    <AvatarFallback>
                      {member.full_name?.[0] || (member.email?.[0]?.toUpperCase() ?? "?")}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="font-medium text-sm">
                      {member.full_name || "Anonymous"}
                      {member.id === currentUserId && (
                        <span className="text-xs text-muted-foreground ml-2">(You)</span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">{member.email}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={roleColor === "purple" ? "default" : roleColor === "blue" ? "outline" : "secondary"}
                    className="text-xs"
                  >
                    <RoleIcon className="h-3 w-3 mr-1" />
                    {roleConfig[member.role].label}
                  </Badge>

                  {isMemberAdmin && member.id !== currentUserId && member.role !== "owner" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-destructive"
                      onClick={() => handleRemoveMember(member.id)}
                    >
                      <UserMinus className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            )
          })}

          {filteredMembers.length === 0 && !loading && (
            <div className="text-center py-8 text-muted-foreground">
              <UserPlus className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>No members found</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}