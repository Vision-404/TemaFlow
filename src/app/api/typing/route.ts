import { NextRequest, NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { channelId, isTyping } = body

    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Broadcast typing status via realtime
    const channel = (supabase as any).channel(`typing:${channelId}`)

    await channel.send({
      type: "broadcast",
      event: "typing",
      payload: {
        user_id: user.id,
        channel_id: channelId,
        is_typing: isTyping,
        timestamp: new Date().toISOString(),
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error broadcasting typing status:", error)
    return NextResponse.json({ error: "Failed to broadcast typing" }, { status: 500 })
  }
}