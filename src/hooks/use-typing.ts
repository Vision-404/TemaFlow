"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { supabase } from "@/lib/supabase"
import { useUser } from "@/hooks/use-user"

interface TypingUser {
  userId: string
  userName: string
  isTyping: boolean
}

export function useTyping(channelId: string) {
  const { user } = useUser()
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([])
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isTypingRef = useRef(false)

  // Subscribe to typing broadcasts
  useEffect(() => {
    if (!channelId || !user) return

    const channel = (supabase as any)
      .channel(`typing:${channelId}`)
      .on("broadcast", { event: "typing" }, (payload: any) => {
        const { user_id, is_typing, user_name } = payload.payload

        // Ignore own typing events
        if (user_id === user.id) return

        setTypingUsers(prev => {
          const existing = prev.find(t => t.userId === user_id)
          if (is_typing) {
            if (existing) {
              return prev.map(t => t.userId === user_id ? { ...t, isTyping: true } : t)
            }
            return [...prev, { userId: user_id, userName: user_name || "Someone", isTyping: true }]
          } else {
            return prev.filter(t => t.userId !== user_id)
          }
        })
      })
      .subscribe()

    return () => {
      ;(supabase as any).removeChannel(channel)
    }
  }, [channelId, user])

  // Broadcast typing status
  const broadcastTyping = useCallback(async (isTyping: boolean) => {
    if (!channelId || !user) return

    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser()
      if (!currentUser) return

      const { data: profile } = await (supabase as any)
        .from("users")
        .select("full_name")
        .eq("id", currentUser.id)
        .single()

      await fetch("/api/typing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId,
          isTyping,
        }),
      })
    } catch (error) {
      console.error("Error broadcasting typing:", error)
    }
  }, [channelId, user])

  // Handle typing start/stop with debounce
  const handleTyping = useCallback(() => {
    if (!channelId || !user) return

    if (!isTypingRef.current) {
      isTypingRef.current = true
      broadcastTyping(true)
    }

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
    }

    // Set timeout to stop typing after 2 seconds of inactivity
    typingTimeoutRef.current = setTimeout(() => {
      isTypingRef.current = false
      broadcastTyping(false)
    }, 2000)
  }, [channelId, user, broadcastTyping])

  const handleStopTyping = useCallback(() => {
    if (!channelId || !user) return

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
      typingTimeoutRef.current = null
    }

    if (isTypingRef.current) {
      isTypingRef.current = false
      broadcastTyping(false)
    }
  }, [channelId, user, broadcastTyping])

  // Get typing indicator text
  const getTypingText = () => {
    if (typingUsers.length === 0) return ""
    if (typingUsers.length === 1) {
      return `${typingUsers[0].userName} is typing...`
    }
    if (typingUsers.length === 2) {
      return `${typingUsers[0].userName} and ${typingUsers[1].userName} are typing...`
    }
    return `${typingUsers.length} people are typing...`
  }

  return {
    typingUsers,
    handleTyping,
    handleStopTyping,
    typingText: getTypingText(),
    isAnyoneTyping: typingUsers.length > 0,
  }
}