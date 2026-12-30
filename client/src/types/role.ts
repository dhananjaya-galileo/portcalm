export type RoleModule = {
  id: string;
  moduleCode: string;
  action: string;
  createdAt: string;
  canRead: boolean;
  canWrite: boolean;
};

export type RoleItem = {
  name: string;
  roleId: string;
  id: string;
  role: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  isSystemRole: boolean;
  modules: RoleModule[];
  users: number;
};

export type GetRolesResponse = {
  success: boolean;
  data: RoleItem[];
};


