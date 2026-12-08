"use client"

import { createContext, useContext, useEffect, useState, ReactNode } from "react"
import { supabase } from "@/lib/supabase"
import { useUser } from "@/hooks/use-user"

export interface Workspace {
  id: string
  name: string
  slug: string
  description?: string
  logo_url?: string
  organization_id?: string
  role?: "owner" | "admin" | "member" | "guest"
}

interface WorkspaceContextType {
  workspaces: Workspace[]
  selectedWorkspace: Workspace | null
  setSelectedWorkspace: (workspace: Workspace | null) => void
  refreshWorkspaces: () => Promise<void>
  isLoading: boolean
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined)

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [selectedWorkspace, setSelectedWorkspaceState] = useState<Workspace | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const { user } = useUser()

  const fetchWorkspaces = async () => {
    if (!user) {
      setWorkspaces([])
      setSelectedWorkspaceState(null)
      setIsLoading(false)
      return
    }

    try {
      // Get workspaces the user has access to via organization membership
      const { data, error } = await supabase
        .from("workspaces")
        .select(`
          id,
          name,
          slug,
          description,
          logo_url,
          organization_id
        `)
        .order("name", { ascending: true })

      if (error) throw error

      // Also get organization memberships to filter workspaces
      const { data: memberships, error: memError } = await supabase
        .from("organization_members")
        .select("organization_id, role")
        .eq("user_id", user.id)

      if (memError) throw memError

      // Get workspace memberships for roles
      const { data: workspaceMembers, error: wmError } = await supabase
        .from("workspace_members")
        .select("workspace_id, role")
        .eq("user_id", user.id)

      if (wmError) throw wmError

      // Filter workspaces based on user's organization memberships
      let accessibleWorkspaces: Workspace[] = []
      if (data) {
        const orgIds = new Set((memberships as { organization_id: string }[] || []).map(m => m.organization_id))
        accessibleWorkspaces = data
          .filter((ws: any) => {
            // If workspace has an organization, check membership
            if (ws.organization_id && orgIds.has(ws.organization_id)) {
              return true
            }
            // If no organization (default workspace), include it
            if (!ws.organization_id) {
              return true
            }
            return false
          })
          .map((ws: any) => ({
            ...ws,
            role: (workspaceMembers?.find((wm: any) => wm.workspace_id === ws.id) as { role: string } | undefined)?.role as "owner" | "admin" | "member" | "guest" || "member"
          }))
      }

      setWorkspaces(accessibleWorkspaces)

      // Set selected workspace to first available or keep current if still valid
      if (accessibleWorkspaces.length > 0) {
        if (!selectedWorkspace || !accessibleWorkspaces.find(w => w.id === selectedWorkspace.id)) {
          setSelectedWorkspaceState(accessibleWorkspaces[0])
        }
      } else {
        setSelectedWorkspaceState(null)
      }
    } catch (error) {
      console.error("Error fetching workspaces:", error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchWorkspaces()
  }, [user])

  const setSelectedWorkspace = (workspace: Workspace | null) => {
    setSelectedWorkspaceState(workspace)
  }

  const refreshWorkspaces = async () => {
    await fetchWorkspaces()
  }

  return (
    <WorkspaceContext.Provider value={{
      workspaces,
      selectedWorkspace,
      setSelectedWorkspace,
      refreshWorkspaces,
      isLoading
    }}>
      {children}
    </WorkspaceContext.Provider>
  )
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext)
  if (!context) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider")
  }
  return context
}