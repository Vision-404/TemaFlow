export const dynamic = 'force-dynamic'

import { MainLayout } from "@/components/layout/main-layout"
import { ChannelHeader } from "@/components/messaging/channel-header"
import { MessageList } from "@/components/messaging/message-list"
import { supabase } from "@/lib/supabase"

interface ChannelPageProps {
  params: {
    channelId: string
  }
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

export default async function ChannelPage({ params }: ChannelPageProps) {
  const channelId = params.channelId
  const channel = await getChannel(channelId)

  if (!channel) {
    return (
      <MainLayout>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">Channel not found</p>
        </div>
      </MainLayout>
    )
  }

  // Get current user for the channel page
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <MainLayout>
      <ChannelHeader
        channelId={channel.id}
        channelName={channel.name}
        channelType={channel.is_private ? "private" : "public"}
      />
      {user && (
        <MessageList
          channelId={channel.id}
          currentUserId={user.id}
        />
      )}
    </MainLayout>
  )
}