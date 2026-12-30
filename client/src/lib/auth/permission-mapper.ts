export type PermissionMap = Record<
  string,
  { canRead: boolean; canWrite: boolean }
>;

export const mapPermissions = (modules: any[] = []) => {
  return modules.reduce((acc, module) => {
    acc[module.moduleCode] = {
      canRead: module.canRead,
      canWrite: module.canWrite,
    };
    return acc;
  }, {} as Record<string, { canRead: boolean; canWrite: boolean }>);
};
