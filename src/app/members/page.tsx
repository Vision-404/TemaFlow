"use client"

import { MainLayout } from "@/components/layout/main-layout"
import { WorkspaceMembers } from "@/components/members/workspace-members"
import { useWorkspace } from "@/hooks/use-workspace"
import { useUser } from "@/hooks/use-user"

export default function MembersPage() {
  const { selectedWorkspace, isLoading: workspaceLoading } = useWorkspace()
  const { user } = useUser()

  if (workspaceLoading || !selectedWorkspace) {
    return (
      <MainLayout>
        <div className="flex-1 p-8 space-y-8 max-w-5xl mx-auto">
          <div className="text-center py-8">
            <p className="text-muted-foreground">Loading workspace...</p>
          </div>
        </div>
      </MainLayout>
    )
  }

  return (
    <MainLayout>
      <div className="flex-1 p-8 space-y-8 max-w-5xl mx-auto">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Members</h1>
          <p className="text-muted-foreground">
            Manage team members and their access levels.
          </p>
        </div>

        <div className="border rounded-lg p-6">
          <WorkspaceMembers
            workspaceId={selectedWorkspace.id}
            currentUserId={user?.id || ""}
          />
        </div>
      </div>
    </MainLayout>
  )
}