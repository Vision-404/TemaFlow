import { NextRequest, NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { name, isPrivate, description, type = "public" } = body

    // Get current user
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Validate input
    if (!name || name.trim().length === 0) {
      return NextResponse.json({ error: "Channel name is required" }, { status: 400 })
    }
    if (name.length > 80) {
      return NextResponse.json({ error: "Channel name must be 80 characters or less" }, { status: 400 })
    }

    // Generate slug
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")

    // Create channel
    const { data: channel, error: channelError } = await (supabase as any)
      .from("channels")
      .insert({
        workspace_id: "default", // TODO: get from context
        name: name.trim(),
        slug,
        type: isPrivate ? "private" : type,
        description: description || "",
        created_by: user.id,
      })
      .select()
      .single()

    if (channelError) {
      // Check for duplicate slug
      if (channelError.code === "23505") {
        return NextResponse.json({ error: "A channel with this name already exists" }, { status: 409 })
      }
      throw channelError
    }

    // Add creator as admin member
    const { error: memberError } = await (supabase as any).from("channel_members").insert({
      channel_id: channel.id,
      user_id: user.id,
      role: "admin",
    })

    if (memberError) {
      // Rollback channel creation
      await (supabase as any).from("channels").delete().eq("id", channel.id)
      throw memberError
    }

    // Update channel member count
    await (supabase as any)
      .from("channels")
      .update({ member_count: 1 })
      .eq("id", channel.id)

    return NextResponse.json({ channel: { ...channel, member_count: 1 } })
  } catch (error) {
    console.error("Error creating channel:", error)
    return NextResponse.json({ error: "Failed to create channel" }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const userId = searchParams.get("user_id")
    const type = searchParams.get("type")

    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    let query = (supabase as any).from("channels").select("*").eq("is_archived", false)

    if (type) {
      query = query.eq("type", type)
    }

    // If user_id provided, filter to channels where user is a member
    if (userId) {
      query = query
        .select(`
          *,
          channel_members!inner(user_id)
        `)
        .eq("channel_members.user_id", userId)
    }

    query = query.order("created_at", { ascending: true })

    const { data, error } = await query

    if (error) throw error

    return NextResponse.json({ channels: data || [] })
  } catch (error) {
    console.error("Error fetching channels:", error)
    return NextResponse.json({ error: "Failed to fetch channels" }, { status: 500 })
  }
}