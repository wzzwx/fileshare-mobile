export function permissionLabel(permission: string): string {
  const flags = permission.split(',').map(p => p.trim()).sort();
  if (flags.includes('admin')) return '管理员';
  if (
    flags.includes('read') &&
    flags.includes('create') &&
    flags.includes('edit') &&
    flags.includes('delete')
  ) return '读写';
  if (flags.length === 1 && flags[0] === 'read') return '只读';
  const LABEL_MAP: Record<string, string> = { read: '读', create: '增', edit: '改', delete: '删' };
  return flags.map(f => LABEL_MAP[f] || f).join('/');
}
