# TeamFlow Phase Plan — Missing Features

## Current State
- Auth: ✅ Supabase signup/login working
- Core messaging: ✅ Channels (public/private), DMs, messages, threads, reactions, typing indicators, search
- UI: ✅ Channel headers, message list with threads, composer, search bar, notification center

## Missing Features (from spec)

### Phase 1: Workspaces + Organizations
- Organizations table with owner/admin/member/guest roles
- Workspaces within organizations (currently single "default" workspace)
- Invite members by email with expiring tokens
- Workspace selector in sidebar

### Phase 2: Roles + RBAC
- Enforce owner/admin/member/guest roles everywhere
- Membership tracking per channel
- Role-based UI visibility

### Phase 3: Unread State + Mentions
- Per-channel unread counts
- Last-read tracking
- @mentions in messages
- Mention badges

### Phase 4: Notifications + Email
- In-app notifications (already have NotificationCenter, need to emit on events)
- Email digest for unread mentions via Resend/SendGrid
- Per-user notification settings

### Phase 5: Admin Panel
- User list with deactivate/reactivate
- Audit log for role changes, deletions, invites, exports
- Workspace export as JSON

### Phase 6: Privacy + GDPR
- User data export
- Account deletion

### Phase 7: Security Hardening
- Rate limiting on auth + message sending
- CSRF protection (cookie-based)
- Input sanitization

### Phase 8: Tests + CI
- Unit tests for critical paths
- Playwright E2E: signup, create workspace, invite, send message, thread, reaction, search
- GitHub Actions: lint, typecheck, tests, build

## Order of Operations
1. Add organizations + membership tables to Supabase schema
2. Add workspace selector to sidebar
3. Add invite flow with expiring tokens
4. Add role enforcement on channels + messages
5. Add unread tracking + mention badges
6. Add @mentions support
7. Add notification emission on message/thread/reaction events
8. Build admin panel
9. Add privacy features
10. Add rate limiting
11. Write tests + CI

Each phase: run build + tests, report results before next phase.