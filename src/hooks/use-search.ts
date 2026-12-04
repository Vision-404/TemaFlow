"use client"

import { useState, useCallback, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { useUser } from "@/hooks/use-user"

interface SearchResult {
  id: string
  content: string
  type: "text" | "file" | "system"
  created_at: string
  channel_id: string
  channel_name: string
  channel_type: string
  author: {
    id: string
    full_name: string | null
    avatar_url: string | null
  }
}

export function useSearch() {
  const { user } = useUser()
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [total, setTotal] = useState(0)
  const [query, setQuery] = useState("")
  const [channelId, setChannelId] = useState<string | null>(null)

  const search = useCallback(async (searchQuery: string, searchChannelId?: string) => {
    if (!searchQuery.trim() || !user) return

    setLoading(true)
    setQuery(searchQuery)
    if (searchChannelId) setChannelId(searchChannelId)

    try {
      const params = new URLSearchParams({
        q: searchQuery,
        limit: "20",
        offset: "0",
      })
      if (searchChannelId) params.set("channel_id", searchChannelId)

      const response = await fetch(`/api/search?${params.toString()}`)
      const data = await response.json()

      if (data.error) throw new Error(data.error)

      setResults(data.results || [])
      setTotal(data.total || 0)
    } catch (error) {
      console.error("Search error:", error)
      setResults([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [user])

  const clearSearch = useCallback(() => {
    setResults([])
    setTotal(0)
    setQuery("")
    setChannelId(null)
  }, [])

  return {
    results,
    loading,
    total,
    query,
    channelId,
    search,
    clearSearch,
  }
}