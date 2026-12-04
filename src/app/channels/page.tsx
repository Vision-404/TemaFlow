export const dynamic = 'force-dynamic'

import { MainLayout } from "@/components/layout/main-layout"
import { ChannelHeader } from "@/components/messaging/channel-header"
import { MessageList } from "@/components/messaging/message-list"
import { supabase } from "@/lib/supabase"

interface Channel {
  id: string
  name: string
  slug: string
  is_general: boolean
  is_private: boolean
  is_archived: boolean
  is_deleted: boolean
  created_at: string
  updated_at: string | null
  description: string | null
  member_count?: number
}

async function getChannels(): Promise<Channel[]> {
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/channels?order=created_at.asc`, {
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
      Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''}`,
    },
    cache: 'no-store'
  })

  if (!response.ok) return []

  const data = await response.json()
  return data.filter((c: Channel) => !c.is_deleted && !c.is_archived)
}

async function getChannel(channelId: string) {
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/channels?id=eq.${channelId}`, {
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
      Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''}`,
    },
    cache: 'no-store'
  })
  if (!response.ok) return null
  const data = await response.json()
  return data[0] || null
}

export default async function ChannelsPage() {
  const channels = await getChannels()

  if (channels.length === 0) {
    return (
      <MainLayout>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">No channels available</p>
        </div>
      </MainLayout>
    )
  }

  // Get the default channel safely
  const generalChannel = channels.find(c => c.is_general || c.slug === "general")
  const defaultChannel = generalChannel || channels[0]

  if (!defaultChannel) {
    return (
      <MainLayout>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">No channels available</p>
        </div>
      </MainLayout>
    )
  }

  // Get current user for the channel page
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <MainLayout>
      <ChannelHeader
        channelId={defaultChannel.id}
        channelName={defaultChannel.name}
        channelType={defaultChannel.is_private ? "private" : "public"}
      />
      {user ? (
        <MessageList
          channelId={defaultChannel.id}
          currentUserId={user.id}
        />
      ) : (
        <div className="flex-1 flex items-center justify-center p-8">
          <p className="text-muted-foreground">
            Please log in to view messages
          </p>
        </div>
      )}
    </MainLayout>
  )
}