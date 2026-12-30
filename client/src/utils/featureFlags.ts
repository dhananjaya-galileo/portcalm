/**
 * Direct password reset (PP-1314): allowed in every environment, including production.
 * Who may use it is enforced by the backend (Super Admin and HR Ops; HR Ops cannot reset a
 * Super Admin account), and every reset is audited.
 */
export const isDirectPasswordResetEnabled = (): boolean => true;
