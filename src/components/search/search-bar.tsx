"use client"

import { useState, useEffect, useRef } from "react"
import { Search, X, ChevronUp, ChevronDown, ChevronRight, MessageSquare, Hash, MessageCircle } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useRouter } from "next/navigation"
import { useSearch } from "@/hooks/use-search"
import { cn } from "@/lib/utils"
import { supabase } from "@/lib/supabase"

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

export function SearchBar({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter()
  const { results, loading, total, query, search, clearSearch } = useSearch()
  const [isOpen, setIsOpen] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (initialQuery) {
      search(initialQuery)
      setIsOpen(true)
    }
  }, [initialQuery, search])

  const handleSearch = (value: string) => {
    if (value.trim().length >= 2) {
      search(value)
      setIsOpen(true)
      setSelectedIndex(-1)
    } else {
      setIsOpen(false)
      clearSearch()
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setIsOpen(false)
      inputRef.current?.blur()
      return
    }

    if (!isOpen) return

    if (e.key === "ArrowDown") {
      e.preventDefault()
      setSelectedIndex(prev => Math.min(prev + 1, results.length - 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setSelectedIndex(prev => Math.max(prev - 1, -1))
    } else if (e.key === "Enter" && selectedIndex >= 0) {
      e.preventDefault()
      const result = results[selectedIndex]
      if (result) {
        navigateToResult(result)
      }
    }
  }

  const navigateToResult = (result: SearchResult) => {
    clearSearch()
    setIsOpen(false)
    inputRef.current?.blur()
    router.push(`/channels/${result.channel_id}?message=${result.id}`)
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diff = now.getTime() - date.getTime()
    const days = Math.floor(diff / (1000 * 60 * 60 * 24))

    if (days === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    } else if (days < 7) {
      return date.toLocaleDateString([], { weekday: 'short' })
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
    }
  }

  const getChannelIcon = (type: string) => {
    if (type === "dm") return <MessageCircle className="h-3 w-3" />
    if (type === "group") return <MessageSquare className="h-3 w-3" />
    return <Hash className="h-3 w-3" />
  }

  return (
    <div className="relative">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          ref={inputRef}
          type="text"
          placeholder="Search messages, files, channels... (⌘K)"
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => query.length >= 2 && setIsOpen(true)}
          onBlur={() => {
            // Delay to allow click on results
            setTimeout(() => setIsOpen(false), 200)
          }}
          className="pl-10 pr-10 h-9 text-sm bg-muted/50 hover:bg-muted focus:bg-background"
          autoComplete="off"
        />
        {query && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6"
            onClick={() => {
              clearSearch()
              inputRef.current?.focus()
            }}
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {isOpen && (query.length >= 2 || total > 0) && (
        <div
          ref={resultsRef}
          className="absolute top-full left-0 right-0 mt-2 bg-popover border border-border rounded-lg shadow-lg overflow-hidden z-50 max-h-96"
          role="listbox"
        >
          {loading ? (
            <div className="p-4 text-center text-muted-foreground">
              <div className="animate-spin h-5 w-5 border-2 border-primary border-t-transparent rounded-full mx-auto mb-2" />
              Searching...
            </div>
          ) : total === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              <Search className="h-6 w-6 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No results found for "{query}"</p>
            </div>
          ) : (
            <>
              <div className="px-3 py-2 border-b border-border text-xs text-muted-foreground flex items-center justify-between">
                <span>{total} result{total !== 1 ? "s" : ""}</span>
                <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px] font-mono">⌘K</kbd>
              </div>
              <ScrollArea className="max-h-[400px]">
                <div className="p-1">
                  {results.map((result, index) => (
                    <button
                      key={result.id}
                      onClick={() => navigateToResult(result)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={cn(
                        "w-full text-left p-3 rounded-md transition-colors",
                        "hover:bg-accent hover:text-accent-foreground",
                        index === selectedIndex && "bg-accent text-accent-foreground",
                        "focus:bg-accent focus:text-accent-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                      )}
                      role="option"
                      aria-selected={index === selectedIndex}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 mt-0.5 text-muted-foreground/70">
                          {getChannelIcon(result.channel_type)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium text-sm truncate block">
                              #{result.channel_name}
                            </span>
                            <span className="text-xs text-muted-foreground whitespace-nowrap">
                              {formatDate(result.created_at)}
                            </span>
                          </div>
                          <p className="text-sm line-clamp-2 break-words">
                            {result.content}
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            {result.author && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                {result.author.avatar_url ? (
                                  <img
                                    src={result.author.avatar_url}
                                    alt=""
                                    className="h-3 w-3 rounded-full"
                                  />
                                ) : (
                                  <div className="h-3 w-3 rounded-full bg-muted flex items-center justify-center">
                                    <span className="text-[10px] font-medium">
                                      {result.author.full_name?.[0]?.toUpperCase()}
                                    </span>
                                  </div>
                                )}
                                <span className="truncate max-w-[120px]">
                                  {result.author.full_name || "Unknown"}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 flex-shrink-0 text-muted-foreground/50" />
                      </div>
                    </button>
                  ))}
                </div>
              </ScrollArea>
            </>
          )}
        </div>
      )}
    </div>
  )
}