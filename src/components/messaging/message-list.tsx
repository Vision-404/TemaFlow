"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { MessageWithReactions } from "@/components/messaging/message-with-reactions"
import { MessageComposer } from "@/components/messaging/message-composer"
import { supabase } from "@/lib/supabase"
import { Loader2, ChevronRight, MessageSquare, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useTyping } from "@/hooks/use-typing"
import { cn } from "@/lib/utils"

interface Message {
  id: string
  content: string
  author_id: string
  author: {
    id: string
    full_name: string | null
    avatar_url: string | null
  } | null
  created_at: string
  type?: "text" | "file" | "system"
  reactions?: { emoji: string; count: number }[]
  thread_reply_count?: number
}

interface ThreadReply {
  id: string
  content: string
  user_id: string
  user: {
    id: string
    full_name: string | null
    avatar_url: string | null
  } | null
  created_at: string
  updated_at: string
  edited_at: string | null
  is_deleted: boolean
}

interface MessageListProps {
  channelId: string
  currentUserId: string
}

export function MessageList({ channelId, currentUserId }: MessageListProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [openThreadId, setOpenThreadId] = useState<string | null>(null)
  const [threadReplies, setThreadReplies] = useState<ThreadReply[]>([])
  const [threadLoading, setThreadLoading] = useState(false)
  const { handleTyping, handleStopTyping, typingText, isAnyoneTyping } = useTyping(channelId)

  // Fetch messages with author info and aggregated reactions
  const fetchMessages = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await (supabase as any)
        .from("messages")
        .select(`
          id,
          content,
          author_id,
          type,
          created_at,
          is_deleted,
          author:author_id (
            id,
            full_name,
            avatar_url
          ),
          reactions (
            emoji
          )
        `)
        .eq("channel_id", channelId)
        .eq("is_deleted", false)
        .order("created_at", { ascending: true })

      if (error) throw error

      const formattedMessages: Message[] = (data || []).map((msg: any) => {
        const reactionCounts: Record<string, number> = {}
        msg.reactions?.forEach((r: any) => {
          reactionCounts[r.emoji] = (reactionCounts[r.emoji] || 0) + 1
        })

        return {
          id: msg.id,
          content: msg.content,
          author_id: msg.author_id,
          author: msg.author,
          created_at: msg.created_at,
          type: msg.type || "text",
          reactions: Object.entries(reactionCounts).map(([emoji, count]) => ({
            emoji,
            count,
          })),
        }
      })

      setMessages(formattedMessages)
    } catch (error) {
      console.error("Error fetching messages:", error)
    } finally {
      setLoading(false)
    }
  }, [channelId])

  // Fetch thread replies
  const fetchThreadReplies = useCallback(async (messageId: string) => {
    setThreadLoading(true)
    try {
      const { data, error } = await (supabase as any)
        .from("thread_replies")
        .select(`
          id,
          content,
          user_id,
          created_at,
          updated_at,
          edited_at,
          is_deleted,
          user:user_id (
            id,
            full_name,
            avatar_url
          )
        `)
        .eq("message_id", messageId)
        .eq("is_deleted", false)
        .order("created_at", { ascending: true })

      if (error) throw error

      setThreadReplies(data || [])
    } catch (error) {
      console.error("Error fetching thread replies:", error)
    } finally {
      setThreadLoading(false)
    }
  }, [])

  // Open thread
  const openThread = useCallback(async (messageId: string) => {
    setOpenThreadId(messageId)
    await fetchThreadReplies(messageId)
  }, [fetchThreadReplies])

  const closeThread = useCallback(() => {
    setOpenThreadId(null)
    setThreadReplies([])
  }, [])

  // Fetch a single message with author info (for realtime inserts)
  const fetchMessageById = useCallback(async (messageId: string): Promise<Message | null> => {
    const { data, error } = await (supabase as any)
      .from("messages")
      .select(`
        id,
        content,
        author_id,
        type,
        created_at,
        is_deleted,
        author:author_id (
          id,
          full_name,
          avatar_url
        ),
        reactions (
          emoji
        )
      `)
      .eq("id", messageId)
      .single()

    if (error || !data || data.is_deleted) return null

    const reactionCounts: Record<string, number> = {}
    data.reactions?.forEach((r: any) => {
      reactionCounts[r.emoji] = (reactionCounts[r.emoji] || 0) + 1
    })

    return {
      id: data.id,
      content: data.content,
      author_id: data.author_id,
      author: data.author,
      created_at: data.created_at,
      type: data.type || "text",
      reactions: Object.entries(reactionCounts).map(([emoji, count]) => ({
        emoji,
        count,
      })),
    }
  }, [])

  // Realtime subscription for new messages
  useEffect(() => {
    if (!channelId) return

    fetchMessages()

    const channel = (supabase as any)
      .channel(`messages:${channelId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `channel_id=eq.${channelId}`,
        },
        async (payload: { new: any }) => {
          const newMessage = await fetchMessageById(payload.new.id)
          if (newMessage) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === newMessage.id)) return prev
              return [...prev, newMessage]
            })
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "thread_replies",
          filter: `message_id=eq.${openThreadId || ""}`,
        },
        () => {
          if (openThreadId) {
            fetchThreadReplies(openThreadId)
          }
        }
      )
      .subscribe()

    return () => {
      ;(supabase as any).removeChannel(channel)
    }
  }, [channelId, fetchMessages, fetchMessageById, openThreadId, fetchThreadReplies])

  // Initial fetch
  useEffect(() => {
    fetchMessages()
  }, [fetchMessages])

  return (
    <div className="flex-1 flex flex-col">
      {/* Messages */}
      <div className="flex-1 p-4 space-y-4 overflow-y-auto">
        {loading ? (
          <div className="text-center py-8">
            <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
            <p className="text-muted-foreground mt-2">Loading messages...</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-muted-foreground">
              No messages yet. Start a conversation!
            </p>
          </div>
        ) : (
          messages.map((message) => {
            const authorName = message.author?.full_name || "Unknown User"
            const isThreadOpen = openThreadId === message.id

            return (
              <div key={message.id} className="flex flex-col">
                <MessageWithReactions
                  messageId={message.id}
                  content={message.content}
                  authorInfo={{
                    full_name: authorName,
                    avatar_url: message.author?.avatar_url || "",
                    email: "",
                  }}
                  createdAt={message.created_at}
                  currentUserId={currentUserId}
                  onOpenThread={openThread}
                  threadReplyCount={message.thread_reply_count}
                  showThreadButton={true}
                />

                {/* Thread Panel */}
                {isThreadOpen && (
                  <div className="ml-12 mt-2 border-l-2 border-border pl-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-medium flex items-center gap-2">
                        <MessageSquare className="h-4 w-4" />
                        Thread ({threadReplies.length} reply{threadReplies.length !== 1 ? "s" : ""})
                      </h4>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={closeThread}
                        aria-label="Close thread"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>

                    {threadLoading ? (
                      <div className="text-center py-4">
                        <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
                      </div>
                    ) : threadReplies.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No replies yet. Start the thread!</p>
                    ) : (
                      threadReplies.map((reply) => (
                        <div
                          key={reply.id}
                          className="flex gap-3 pb-3 border-b border-border/50 last:border-0"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                              <span className="font-medium text-foreground">
                                {reply.user?.full_name || "Unknown User"}
                              </span>
                              <span>{new Date(reply.created_at).toLocaleTimeString()}</span>
                              {reply.edited_at && (
                                <span className="text-xs">(edited)</span>
                              )}
                            </div>
                            <p className="text-sm">{reply.content}</p>
                          </div>
                        </div>
                      ))
                    )}

                    {/* Thread Reply Composer */}
                    <MessageComposer
                      channelId={channelId}
                      threadParentId={openThreadId || undefined}
                      onMessageSent={() => fetchThreadReplies(openThreadId!)}
                    />
                  </div>
                )}
              </div>
            )
          })
        )}

        {/* Typing Indicator */}
        {isAnyoneTyping && (
          <div className="flex items-center gap-2 px-4 py-1 text-xs text-muted-foreground animate-pulse">
            <div className="flex gap-1">
              <div className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce" />
              <div className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: "0.1s" }} />
              <div className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: "0.2s" }} />
            </div>
            <span>{typingText}</span>
          </div>
        )}
      </div>

      {/* Main Message Composer */}
      <MessageComposer
        channelId={channelId}
        onMessageSent={fetchMessages}
        handleTyping={handleTyping}
        handleStopTyping={handleStopTyping}
      />
    </div>
  )
}