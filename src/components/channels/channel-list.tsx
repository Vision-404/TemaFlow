"use client"

import { useState, useEffect, useCallback } from "react"
import { Hash, MessageCircle, Users, Shield, ChevronDown, Loader2, Plus, Search, Bell } from "lucide-react"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"
import { Input } from "@/components/ui/input"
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

interface Channel {
  id: string
  name: string
  slug: string
  type: "public" | "private" | "dm" | "group"
  isPrivate?: boolean
  isGeneral?: boolean
  isActive?: boolean
  memberCount?: number
  createdAt?: string
  isDeleted?: boolean
  isArchived?: boolean
  description?: string | null
}

interface ChannelListProps {
  currentChannelId?: string
}

export function ChannelList({ currentChannelId }: ChannelListProps) {
  const [showDirectMessages, setShowDirectMessages] = useState(true)
  const [channels, setChannels] = useState<Channel[]>([])
  const [dmChannels, setDmChannels] = useState<Channel[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [showCreateChannel, setShowCreateChannel] = useState(false)
  const { user } = useUser()

  const fetchChannels = useCallback(async () => {
    if (!user) return
    try {
      // Fetch public/private channels
      const { data: publicData, error: publicError } = await (supabase as any)
        .from("channels")
        .select("*")
        .in("type", ["public", "private"])
        .eq("is_archived", false)
        .order("created_at", { ascending: true })

      if (publicError) throw publicError

      const publicChannels: Channel[] = (publicData || []).map((c: any) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        type: c.type,
        isPrivate: c.type === "private",
        isGeneral: c.slug === "general" || c.name.toLowerCase() === "general",
        memberCount: c.member_count,
        createdAt: c.created_at,
        isDeleted: c.is_archived,
        isArchived: c.is_archived,
        description: c.description,
      }))

      setChannels(publicChannels)

      // Fetch DM and group channels where current user is a member
      const { data: dmData, error: dmError } = await (supabase as any)
        .from("channels")
        .select(`
          *,
          channel_members!inner(user_id)
        `)
        .in("type", ["dm", "group"])
        .eq("is_archived", false)
        .eq("channel_members.user_id", user.id)
        .order("created_at", { ascending: false })

      if (dmError) throw dmError

      const dmChannels: Channel[] = (dmData || []).map((c: any) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        type: c.type,
        memberCount: c.member_count,
        createdAt: c.created_at,
      }))

      setDmChannels(dmChannels)
    } catch (error) {
      console.error("Error fetching channels:", error)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    fetchChannels()

    // Subscribe to realtime channel changes
    const channel = (supabase as any)
      .channel("channel-list-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "channels",
        },
        () => {
          fetchChannels()
        }
      )
      .subscribe()

    // Subscribe to channel_members changes for DMs
    const memberChannel = (supabase as any)
      .channel("channel-member-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "channel_members",
        },
        () => {
          fetchChannels()
        }
      )
      .subscribe()

    return () => {
      ;(supabase as any).removeChannel(channel)
      ;(supabase as any).removeChannel(memberChannel)
    }
  }, [fetchChannels])

  const filteredChannels = channels.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.description?.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const filteredDmChannels = dmChannels.filter(
    (c) => c.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const generalChannel = filteredChannels.find((c) => c.isGeneral)
  const regularChannels = filteredChannels.filter((c) => !c.isGeneral)

  const handleCreateChannel = async (name: string, isPrivate: boolean) => {
    if (!user) return
    try {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
      const { data, error } = await (supabase as any)
        .from("channels")
        .insert({
          workspace_id: "default", // TODO: get from context
          name,
          slug,
          type: isPrivate ? "private" : "public",
          created_by: user.id,
          description: "",
        })
        .select()
        .single()

      if (error) throw error

      // Add creator as member
      await (supabase as any).from("channel_members").insert({
        channel_id: data.id,
        user_id: user.id,
        role: "admin",
      })

      setShowCreateChannel(false)
    } catch (error) {
      console.error("Error creating channel:", error)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col h-full">
        <div className="px-3 py-2 border-b border-border">
          <Input
            placeholder="Filter channels..."
            className="text-xs h-8"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center justify-center flex-1">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Search + Create Channel */}
      <div className="px-3 py-2 border-b border-border space-y-2">
        <Input
          placeholder="Filter channels..."
          className="text-xs h-8"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start gap-2"
          onClick={() => setShowCreateChannel(true)}
        >
          <Plus className="h-4 w-4" />
          <span>Create Channel</span>
        </Button>
      </div>

      {/* Public Channels */}
      <ScrollArea className="flex-1">
        <nav className="space-y-1 px-2">
          {/* Channels Header */}
          <div className="flex items-center justify-between px-2 py-1">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1">
              <Hash className="h-3 w-3" />
              Channels
            </h3>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => setShowCreateChannel(true)}
              aria-label="Create channel"
            >
              <Plus className="h-3 w-3" />
            </Button>
          </div>

          {generalChannel && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <a
                    href={`/channels/${generalChannel.id}`}
                    className={cn(
                      "flex items-center gap-3 rounded-md px-3 py-1.5 text-sm font-medium",
                      "hover:bg-accent hover:text-accent-foreground",
                      currentChannelId === generalChannel.id && "bg-accent text-accent-foreground",
                      "transition-colors"
                    )}
                  >
                    <Hash className="h-4 w-4" />
                    <span>{generalChannel.name}</span>
                  </a>
                </TooltipTrigger>
                <TooltipContent side="right">
                  General channel (default)
                </TooltipContent>
                </Tooltip>
              </TooltipProvider>
          )}

          {regularChannels.map((channel) => (
            <TooltipProvider key={channel.id}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <a
                    href={`/channels/${channel.id}`}
                    className={cn(
                      "flex items-center gap-3 rounded-md px-3 py-1.5 text-sm font-medium",
                      "hover:bg-accent hover:text-accent-foreground",
                      currentChannelId === channel.id && "bg-accent text-accent-foreground",
                      "transition-colors"
                    )}
                  >
                    <Hash className="h-4 w-4 opacity-60" />
                    <span>{channel.name}</span>
                    {channel.isPrivate && (
                      <Shield className="ml-auto h-3 w-3 opacity-60" />
                    )}
                    {channel.memberCount && channel.memberCount > 0 && (
                      <Badge variant="outline" className="ml-auto text-xs h-4">
                        {channel.memberCount}
                      </Badge>
                    )}
                  </a>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {channel.description || `#${channel.name}`}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ))}

          {channels.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground text-center">
              No channels yet. Click "Create Channel" to start!
            </p>
          )}
        </nav>
      </ScrollArea>

      {/* Direct Messages Header */}
      <div className="px-3 py-1 border-t border-border">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-between px-3 text-xs font-semibold text-muted-foreground hover:text-foreground"
          onClick={() => setShowDirectMessages(!showDirectMessages)}
        >
          <span className="flex items-center gap-2">
            <MessageCircle className="h-3 w-3" />
            Direct Messages
          </span>
          <ChevronDown
            className={cn(
              "h-3 w-3 transition-transform",
              showDirectMessages && "rotate-180"
            )}
          />
        </Button>
      </div>

      {/* Direct Messages */}
      {showDirectMessages && (
        <ScrollArea className="flex-1 min-h-0">
          <nav className="space-y-1 px-2">
            {filteredDmChannels.map((channel) => (
              <TooltipProvider key={channel.id}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <a
                      href={`/channels/${channel.id}`}
                      className={cn(
                        "flex items-center gap-3 rounded-md px-3 py-1.5 text-sm font-medium",
                        "hover:bg-accent hover:text-accent-foreground",
                        currentChannelId === channel.id && "bg-accent text-accent-foreground",
                        "transition-colors"
                      )}
                    >
                      <div className="relative">
                        <Avatar className="h-7 w-7">
                          <AvatarFallback>
                            {channel.name?.[0]?.toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        {channel.type === "group" && (
                          <span className="absolute -bottom-1 -right-1 bg-primary text-primary-foreground text-[8px] rounded-full w-4 h-4 flex items-center justify-center">
                            <Users className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                      <span className="flex-1 truncate">{channel.name}</span>
                      {channel.memberCount && channel.type === "group" && (
                        <Badge variant="outline" className="text-xs h-4">
                          {channel.memberCount}
                        </Badge>
                      )}
                    </a>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    {channel.type === "dm" ? `DM with ${channel.name}` : `#${channel.name}`}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ))}

            {dmChannels.length === 0 && searchQuery === "" && (
              <p className="px-3 py-2 text-xs text-muted-foreground text-center">
                No direct messages yet
              </p>
            )}
          </nav>
        </ScrollArea>
      )}

      {/* Create Channel Modal */}
      {showCreateChannel && (
        <CreateChannelModal
          onClose={() => setShowCreateChannel(false)}
          onCreate={handleCreateChannel}
        />
      )}
    </div>
  )
}

function CreateChannelModal({
  onClose,
  onCreate,
}: {
  onClose: () => void
  onCreate: (name: string, isPrivate: boolean) => void
}) {
  const [name, setName] = useState("")
  const [isPrivate, setIsPrivate] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("Channel name is required")
      return
    }
    if (name.length > 80) {
      setError("Channel name must be 80 characters or less")
      return
    }
    setError("")
    onCreate(name.trim(), isPrivate)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-card rounded-lg shadow-xl w-full max-w-md p-6">
        <h2 className="text-lg font-semibold mb-4">Create Channel</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Channel Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., project-alpha"
              autoFocus
              maxLength={80}
            />
            <p className="text-xs text-muted-foreground mt-1">
              Lowercase, no spaces. 80 characters max.
            </p>
            {error && <p className="text-xs text-destructive mt-1">{error}</p>}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="private"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            <label htmlFor="private" className="text-sm">
              Private channel
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            {isPrivate
              ? "Only invited members can view and join."
              : "Anyone in the workspace can view and join."}
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Create Channel</Button>
          </div>
        </form>
      </div>
    </div>
  )
}