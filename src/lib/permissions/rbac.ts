import type { UserRoleCode } from '@/types/domain';

export type PermissionKey =
  | 'farm.read'
  | 'farm.manage'
  | 'users.manage'
  | 'master.write'
  | 'ops.read'
  | 'ops.write'
  | 'ops.delete'
  | 'health.write'
  | 'reproduction.write'
  | 'formulation.write'
  | 'inventory.write'
  | 'finance.read'
  | 'finance.write'
  | 'reports.read'
  | 'reports.export'
  | 'audit.read';

const ALL_PERMISSIONS: PermissionKey[] = [
  'farm.read',
  'farm.manage',
  'users.manage',
  'master.write',
  'ops.read',
  'ops.write',
  'ops.delete',
  'health.write',
  'reproduction.write',
  'formulation.write',
  'inventory.write',
  'finance.read',
  'finance.write',
  'reports.read',
  'reports.export',
  'audit.read',
];

export const ROLE_PERMISSIONS: Record<UserRoleCode, readonly PermissionKey[]> = {
  owner: ALL_PERMISSIONS,
  administrator: ALL_PERMISSIONS,
  manager: [
    'farm.read',
    'master.write',
    'ops.read',
    'ops.write',
    'ops.delete',
    'health.write',
    'reproduction.write',
    'formulation.write',
    'inventory.write',
    'finance.read',
    'finance.write',
    'reports.read',
    'reports.export',
    'audit.read',
  ],
  operator: [
    'farm.read',
    'ops.read',
    'ops.write',
    'health.write',
    'reproduction.write',
    'reports.read',
  ],
  technical_staff: [
    'farm.read',
    'ops.read',
    'ops.write',
    'health.write',
    'reproduction.write',
    'formulation.write',
    'reports.read',
    'reports.export',
    'audit.read',
  ],
  viewer: [
    'farm.read',
    'ops.read',
    'finance.read',
    'reports.read',
    'reports.export',
  ],
};

export function hasPermission(role: UserRoleCode | null | undefined, permission: PermissionKey): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export class AuthorizationError extends Error {
  public readonly statusCode = 403;
  constructor(message = 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.') {
    super(message);
    this.name = 'AuthorizationError';
  }
}

export function assertPermission(role: UserRoleCode | null | undefined, permission: PermissionKey): void {
  if (!hasPermission(role, permission)) {
    throw new AuthorizationError(
      `Akses ditolak: peran "${role ?? 'tidak dikenal'}" tidak memiliki izin "${permission}".`
    );
  }
}
