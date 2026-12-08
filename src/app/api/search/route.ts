import { NextRequest, NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const query = searchParams.get("q")
    const channelId = searchParams.get("channel_id")
    const limit = parseInt(searchParams.get("limit") || "20")
    const offset = parseInt(searchParams.get("offset") || "0")

    if (!query || query.trim().length === 0) {
      return NextResponse.json({ error: "Search query is required" }, { status: 400 })
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Build search query
    let searchQuery = (supabase as any)
      .from("messages")
      .select(`
        id,
        content,
        type,
        created_at,
        channel_id,
        author_id,
        author:author_id (id, full_name, avatar_url),
        channel:channel_id (id, name, type)
      `)
      .eq("is_deleted", false)
      .ilike("content", `%${query}%`)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1)

    if (channelId) {
      searchQuery = searchQuery.eq("channel_id", channelId)
    }

    // Only show messages from channels the user is a member of
    const { data: userChannels } = await (supabase as any)
      .from("channel_members")
      .select("channel_id")
      .eq("user_id", user.id)

    const userChannelIds = userChannels?.map((c: any) => c.channel_id) || []

    if (userChannelIds.length > 0) {
      searchQuery = searchQuery.in("channel_id", userChannelIds)
    } else {
      return NextResponse.json({ results: [], total: 0 })
    }

    const { data, error, count } = await searchQuery

    if (error) throw error

    // Format results
    const results = (data || []).map((msg: any) => ({
      id: msg.id,
      content: msg.content,
      type: msg.type,
      created_at: msg.created_at,
      channel_id: msg.channel_id,
      channel_name: msg.channel?.name,
      channel_type: msg.channel?.type,
      author: {
        id: msg.author?.id,
        full_name: msg.author?.full_name,
        avatar_url: msg.author?.avatar_url,
      },
    }))

    return NextResponse.json({ results, total: count || 0 })
  } catch (error) {
    console.error("Error searching messages:", error)
    return NextResponse.json({ error: "Search failed" }, { status: 500 })
  }
}