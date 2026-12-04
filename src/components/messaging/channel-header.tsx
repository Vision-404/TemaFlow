"use client"

import { useState, useEffect } from "react"
import { Users, Hash, Lock, MessageCircle, Settings, ChevronDown, Edit2, X, Info, Bell } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { supabase } from "@/lib/supabase"
import { useUser } from "@/hooks/use-user"

interface ChannelHeaderProps {
  channelId: string
  channelName?: string
  channelType?: "public" | "private" | "dm" | "group"
  unreadCount?: number
}

export function ChannelHeader({
  channelId,
  channelName = channelId,
  channelType = "public",
  unreadCount,
}: ChannelHeaderProps) {
  const { user } = useUser()
  const [memberCount, setMemberCount] = useState(0)
  const [topic, setTopic] = useState("")
  const [description, setDescription] = useState("")
  const [dmOtherUser, setDmOtherUser] = useState<{ name: string; avatar: string | null } | null>(null)
  const [loading, setLoading] = useState(true)
  const [showDropdown, setShowDropdown] = useState(false)
  const [isMember, setIsMember] = useState(false)

  // Fetch channel details
  useEffect(() => {
    const fetchChannelDetails = async () => {
      if (!channelId) return

      try {
        // Get channel info with member count
        const { data: channel, error: channelError } = await (supabase as any)
          .from("channels")
          .select("member_count, description, topic")
          .eq("id", channelId)
          .single()

        if (channelError) throw channelError

        if (channel) {
          setMemberCount(channel.member_count || 0)
          setDescription(channel.description || "")
          setTopic(channel.topic || "")
        }

        // Check if current user is a member
        if (user) {
          const { data: membership } = await (supabase as any)
            .from("channel_members")
            .select("role")
            .eq("channel_id", channelId)
            .eq("user_id", user.id)
            .single()

          setIsMember(!!membership)
        }

        // For DMs, fetch the other user
        if ((channelType === "dm" || channelType === "group") && user) {
          const { data: members } = await (supabase as any)
            .from("channel_members")
            .select("user_id, users!inner(id, full_name, avatar_url)")
            .eq("channel_id", channelId)
            .neq("user_id", user.id)

          if (members && members.length > 0) {
            if (channelType === "dm") {
              // DM with one other user
              const otherUser = members[0]
              setDmOtherUser({
                name: otherUser.users?.full_name || "Unknown User",
                avatar: otherUser.users?.avatar_url || null,
              })
            } else {
              // Group DM - show member count
            }
          }
        }
      } catch (error) {
        console.error("Error fetching channel details:", error)
      } finally {
        setLoading(false)
      }
    }

    fetchChannelDetails()

    // Subscribe to member count changes
    const memberChannel = (supabase as any)
      .channel(`channel-members:${channelId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "channel_members",
          filter: `channel_id=eq.${channelId}`,
        },
        () => {
          fetchChannelDetails()
        }
      )
      .subscribe()

    return () => {
      ;(supabase as any).removeChannel(memberChannel)
    }
  }, [channelId, channelType, user])

  // Handle leave channel
  const handleLeaveChannel = async () => {
    if (!user) return
    try {
      await (supabase as any)
        .from("channel_members")
        .delete()
        .eq("channel_id", channelId)
        .eq("user_id", user.id)

      // Decrement member count
      await (supabase as any)
        .rpc("decrement_channel_member_count", { channel_id: channelId })
        .catch(() => {
          // Fallback if RPC doesn't exist
          ;(supabase as any)
            .from("channels")
            .update({ member_count: Math.max(0, memberCount - 1) })
            .eq("id", channelId)
        })

      setShowDropdown(false)
      window.location.href = "/channels"
    } catch (error) {
      console.error("Error leaving channel:", error)
    }
  }

  // Determine display name for DMs
  const displayName = channelType === "dm" && dmOtherUser ? dmOtherUser.name : channelName
  const displayAvatar = channelType === "dm" && dmOtherUser ? dmOtherUser.avatar : null

  if (loading) {
    return (
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card/50">
        <div className="flex items-center space-x-3">
          <div className="h-6 w-48 bg-muted animate-pulse rounded" />
        </div>
      </div>
    )
  }

  const getChannelIcon = () => {
    if (channelType === "dm") return <MessageCircle className="h-4 w-4" />
    if (channelType === "group") return <Users className="h-4 w-4" />
    if (channelType === "private") return <Lock className="h-4 w-4" />
    return <Hash className="h-4 w-4" />
  }

  const getChannelBadge = () => {
    if (channelType === "dm") return "DM"
    if (channelType === "group") return "Group"
    return channelType
  }

  return (
    <TooltipProvider>
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card/50">
        <div className="flex items-center space-x-3 min-w-0 flex-1">
          {/* Channel Avatar / Icon */}
          {channelType === "dm" ? (
            <Avatar className="h-8 w-8">
              <AvatarImage src={displayAvatar || undefined} alt={displayName} />
              <AvatarFallback>{displayName?.[0]?.toUpperCase()}</AvatarFallback>
            </Avatar>
          ) : channelType === "group" ? (
            <Avatar className="h-8 w-8 bg-primary/10">
              <Users className="h-5 w-5 text-primary" />
            </Avatar>
          ) : (
            <div className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center">
              {getChannelIcon()}
            </div>
          )}

          {/* Channel Info */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-semibold truncate">{displayName}</h1>
              {channelType !== "dm" && (
                <Badge variant="outline" className="text-xs whitespace-nowrap">
                  {getChannelBadge()}
                </Badge>
              )}
              {unreadCount && unreadCount > 0 && (
                <Badge variant="secondary" className="text-xs whitespace-nowrap">
                  {unreadCount} unread
                </Badge>
              )}
            </div>

            {/* Topic & Member Count */}
            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
              {topic && (
                <span className="truncate flex-1" title={topic}>
                  {topic}
                </span>
              )}
              {channelType !== "dm" && (
                <>
                  <span className="flex items-center gap-1">
                    <Users className="h-3 w-3" />
                    {memberCount} member{memberCount !== 1 ? "s" : ""}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 ml-4">
          {channelType !== "dm" && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Channel info"
                >
                  <Info className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left" className="max-w-xs">
                <div className="space-y-2 p-2">
                  <p className="text-sm font-medium">{displayName}</p>
                  <p className="text-xs text-muted-foreground">{description || "No description"}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {memberCount} member{memberCount !== 1 ? "s" : ""}
                    </span>
                    {channelType === "private" && (
                      <span className="flex items-center gap-1">
                        <Lock className="h-3 w-3" />
                        Private
                      </span>
                    )}
                    {channelType === "public" && (
                      <span className="flex items-center gap-1">
                        <Hash className="h-3 w-3" />
                        Public
                      </span>
                    )}
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
          )}

          <DropdownMenu open={showDropdown} onOpenChange={setShowDropdown}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Channel options">
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal">
                {displayName}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />

              {channelType !== "dm" && (
                <>
                  <DropdownMenuItem onClick={() => (window.location.href = `/channels/${channelId}/settings`)}>
                    <Settings className="h-4 w-4 mr-2" />
                    Channel Settings
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => (window.location.href = `/channels/${channelId}/members`)}>
                    <Users className="h-4 w-4 mr-2" />
                    Members ({memberCount})
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}

              {isMember && channelType !== "dm" && (
                <DropdownMenuItem
                  onClick={handleLeaveChannel}
                  className="text-destructive focus:text-destructive"
                >
                  <X className="h-4 w-4 mr-2" />
                  Leave Channel
                </DropdownMenuItem>
              )}

              {channelType === "dm" && (
                <DropdownMenuItem className="text-destructive focus:text-destructive">
                  <X className="h-4 w-4 mr-2" />
                  Close DM
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </TooltipProvider>
  )
}