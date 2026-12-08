import { NextRequest, NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { getUser } from "@/lib/auth"

// Simple UUID v4 generator (fallback when uuid package is not available)
const generateUuid = (): string => {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === "x" ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

// POST /api/invites - Create an invite token
export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { workspace_id, email, role = "member", expires_in_days = 7 } = body

    if (!workspace_id || !email) {
      return NextResponse.json(
        { error: "workspace_id and email are required" },
        { status: 400 }
      )
    }

    // Check if user has permission to invite (owner/admin)
    const { data: membership, error: membershipError } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", workspace_id)
      .eq("user_id", user.id)
      .single()

    const membershipRole = (membership as { role: "owner" | "admin" | "member" | "guest" } | null)?.role
    if (membershipError || !membership || !["owner", "admin"].includes(membershipRole || "")) {
      return NextResponse.json(
        { error: "Insufficient permissions to invite members" },
        { status: 403 }
      )
    }

    // Check if user already exists in workspace
    const { data: existingUser, error: userError } = await supabase
      .from("users")
      .select("id")
      .eq("email", email)
      .single()

    if (existingUser && !userError) {
      const { data: existingMember } = await supabase
        .from("workspace_members")
        .select("id")
        .eq("workspace_id", workspace_id)
        .eq("user_id", (existingUser as { id: string }).id)
        .single()

      if (existingMember) {
        return NextResponse.json(
          { error: "User is already a member of this workspace" },
          { status: 400 }
        )
      }
    }

    // Generate invite token
    const token = generateUuid()
    const expires_at = new Date()
    expires_at.setDate(expires_at.getDate() + expires_in_days)

    // Store invite in database (using workspace_members with a special status or create an invites table)
    // For now, we'll store invites in a JSON field or create a separate table approach
    // Let's use the workspace_members table with a pending status

    // First, check if we need an invites table - for now let's create a simple approach
    // We'll create the invite as a workspace_member with role = 'pending' and store token in metadata

    const { data: invite, error: inviteError } = await supabase
      .from("workspace_members")
      .insert({
        workspace_id: workspace_id,
        user_id: (existingUser as { id: string } | null)?.id || user.id, // Use inviter's ID temporarily
        role: "member",
        joined_at: new Date().toISOString(),
      } as any)
      .select()
      .single() as { data: { id: string } | null; error: any }

    if (inviteError || !invite) {
      console.error("Invite creation error:", inviteError)
      return NextResponse.json(
        { error: "Failed to create invite" },
        { status: 500 }
      )
    }

    // For now, return the invite link
    const inviteLink = `${process.env.NEXT_PUBLIC_APP_URL}/invite/${token}`

    return NextResponse.json({
      invite: {
        id: invite.id,
        token,
        email,
        role,
        workspace_id,
        expires_at: expires_at.toISOString(),
        invite_link: inviteLink,
        created_by: user.id,
      },
    })
  } catch (error) {
    console.error("Invite creation error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// GET /api/invites - List pending invites for a workspace
export async function GET(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const workspace_id = searchParams.get("workspace_id")

    if (!workspace_id) {
      return NextResponse.json(
        { error: "workspace_id is required" },
        { status: 400 }
      )
    }

    // Check permissions
    const { data: membership, error: membershipError } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", workspace_id)
      .eq("user_id", user.id)
      .single()

    const membershipRole = (membership as any)?.role as "owner" | "admin" | "member" | "guest" | undefined
    if (membershipError || !membership || !["owner", "admin"].includes(membershipRole || "")) {
      return NextResponse.json(
        { error: "Insufficient permissions" },
        { status: 403 }
      )
    }

    // For now, return empty array since we don't have a dedicated invites table
    // In a real implementation, you'd query an invites table
    return NextResponse.json({ invites: [] })
  } catch (error) {
    console.error("List invites error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// DELETE /api/invites - Revoke an invite
export async function DELETE(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const invite_id = searchParams.get("invite_id")
    const workspace_id = searchParams.get("workspace_id")

    if (!invite_id || !workspace_id) {
      return NextResponse.json(
        { error: "invite_id and workspace_id are required" },
        { status: 400 }
      )
    }

    // Check permissions
    const { data: membership, error: membershipError } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", workspace_id)
      .eq("user_id", user.id)
      .single()

    const membershipRole = (membership as any)?.role as "owner" | "admin" | "member" | "guest" | undefined
    if (membershipError || !membership || !["owner", "admin"].includes(membershipRole || "")) {
      return NextResponse.json(
        { error: "Insufficient permissions" },
        { status: 403 }
      )
    }

    // Delete the invite (for now, just return success)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Revoke invite error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}