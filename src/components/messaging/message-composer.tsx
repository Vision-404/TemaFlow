"use client"

import { useState, useRef } from "react"
import { Send, Smile, Paperclip, MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { supabase } from "@/lib/supabase"

interface MessageComposerProps {
  channelId: string
  threadParentId?: string
  onMessageSent?: () => void
  handleTyping?: () => void
  handleStopTyping?: () => void
}

export function MessageComposer({
  channelId,
  threadParentId,
  onMessageSent,
  handleTyping,
  handleStopTyping
}: MessageComposerProps) {
  const [message, setMessage] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const hasStartedTyping = useRef(false)

  const handleSend = async () => {
    if (!message.trim()) return

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const insertData: any = {
        channel_id: channelId,
        author_id: user.id,
        content: message.trim(),
        type: "text",
      }

      if (threadParentId) {
        insertData.metadata = { thread_parent_id: threadParentId }
      }

      const { error } = await (supabase as any)
        .from("messages")
        .insert(insertData)

      if (error) throw error

      // If this is a thread reply, also insert into thread_replies
      if (threadParentId) {
        const { data: newMessage } = await (supabase as any)
          .from("messages")
          .select("id")
          .eq("channel_id", channelId)
          .eq("author_id", user.id)
          .eq("content", message.trim())
          .order("created_at", { ascending: false })
          .limit(1)
          .single()

        if (newMessage) {
          await (supabase as any).from("thread_replies").insert({
            message_id: threadParentId,
            user_id: user.id,
            content: message.trim(),
          })
        }
      }

      setMessage("")
      onMessageSent?.()
      handleStopTyping?.()
      hasStartedTyping.current = false
    } catch (error) {
      console.error("Error sending message:", error)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMessage(e.target.value)

    // Trigger typing indicator
    if (!hasStartedTyping.current && e.target.value.length > 0) {
      hasStartedTyping.current = true
      handleTyping?.()
    } else if (hasStartedTyping.current && e.target.value.length === 0) {
      hasStartedTyping.current = false
      handleStopTyping?.()
    } else if (e.target.value.length > 0) {
      handleTyping?.()
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleFileUpload = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      // Upload file to storage
      const fileExt = file.name.split(".").pop()
      const fileName = `${Date.now()}-${Math.random()}.${fileExt}`
      const filePath = `${channelId}/${fileName}`

      const { error: uploadError } = await (supabase as any)
        .storage
        .from("files")
        .upload(filePath, file)

      if (uploadError) throw uploadError

      // Create message with file reference
      const { error: insertError } = await (supabase as any).from("messages").insert({
        channel_id: channelId,
        author_id: user.id,
        content: file.name,
        type: "file",
        metadata: {
          storage_path: filePath,
          file_size: file.size,
          mime_type: file.type,
          file_name: file.name,
          thread_parent_id: threadParentId,
        },
      })

      if (insertError) throw insertError

      onMessageSent?.()
    } catch (error) {
      console.error("Error uploading file:", error)
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
    }
  }

  return (
    <div className="border-t border-border p-4 bg-card">
      <form onSubmit={(e) => e.preventDefault()} className="flex items-end gap-2">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          className="hidden"
          accept="image/*,video/*,document/*"
        />

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={handleFileUpload}
          aria-label="Attach file"
        >
          <Paperclip className="h-5 w-5" />
        </Button>

        <div className="flex-1">
          <Input
            type="text"
            placeholder={threadParentId ? "Reply in thread..." : "Message..."}
            value={message}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onBlur={handleStopTyping}
            className="w-full text-sm"
          />
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Add emoji"
        >
          <Smile className="h-5 w-5" />
        </Button>

        <Button
          type="button"
          size="icon"
          className="h-8 w-8 bg-primary text-primary-foreground hover:bg-primary/90"
          onClick={handleSend}
          disabled={!message.trim()}
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>

      {threadParentId && (
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <MessageSquare className="h-3.5 w-3.5" />
          <span>Replying in thread</span>
        </div>
      )}
    </div>
  )
}