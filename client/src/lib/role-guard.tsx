import { VISA_ROLES } from "./auth/permissions";

type Props = {
  allowedRoles: string[];
  children: React.ReactNode;
};

export function RoleGuard({ allowedRoles, children }: Props) {
  const role = VISA_ROLES.APPROVER;

  if (!allowedRoles.includes(role)) {
    return (
      <div className="flex items-center justify-center h-40 text-red-500 font-semibold">
        Access Denied
      </div>
    );
  }

  return <>{children}</>;
}
