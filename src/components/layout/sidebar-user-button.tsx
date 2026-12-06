'use client';

import { UserButton, useUser } from '@clerk/nextjs';

interface SidebarUserButtonProps {
  isCollapsed?: boolean;
}

export function SidebarUserButton({ isCollapsed = false }: SidebarUserButtonProps) {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? '';
  const displayName = user?.fullName?.trim() || user?.username || email || 'Account';
  const showEmailLine = Boolean(email) && displayName !== email;

  return (
    <div className="flex min-h-11 items-center gap-3 min-w-0">
      <UserButton appearance={{ elements: { avatarBox: 'w-10 h-10' } }} />
      {!isCollapsed && (
        <div className="min-w-0 flex-1 leading-tight">
          <div className="type-label font-semibold text-zinc-100 truncate">{displayName}</div>
          {showEmailLine && (
            <div className="type-small text-zinc-500 truncate">{email}</div>
          )}
        </div>
      )}
    </div>
  );
}
