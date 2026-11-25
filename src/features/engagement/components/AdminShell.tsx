import { Outlet } from 'react-router';

import { AdminNav } from './AdminNav';

/** Shared chrome for the admin subtree. Security is enforced below the UI. */
export function AdminShell() {
  return (
    <div className="bg-canvas">
      <AdminNav />
      <Outlet />
    </div>
  );
}
