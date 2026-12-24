/** Consistent table primitives. Wrap in <Card> and <TableScroll>. */
export function TableScroll({ children }: { children: React.ReactNode }) {
  return <div className="relative overflow-x-auto">{children}</div>;
}
export function Table({ children, minWidth = 640 }: { children: React.ReactNode; minWidth?: number }) {
  return (
    <table className="rows w-full border-separate border-spacing-0 text-[13px]" style={{ minWidth }}>
      {children}
    </table>
  );
}
export function Th({ children, align = 'left', className = '' }: { children?: React.ReactNode; align?: 'left' | 'right'; className?: string }) {
  return (
    <th
      scope="col"
      className={`sticky top-0 border-b border-line bg-[#FAF9F8] px-4 py-2 text-xs font-medium text-ink-500 first:rounded-tl-lg last:rounded-tr-lg ${align === 'right' ? 'text-right' : 'text-left'} ${className}`}
    >
      {children}
    </th>
  );
}
export function Td({ children, align = 'left', className = '' }: { children?: React.ReactNode; align?: 'left' | 'right'; className?: string }) {
  return (
    <td className={`border-b border-[#EFEDEA] px-4 py-2.5 align-middle group-last:border-b-0 ${align === 'right' ? 'text-right tabular-nums' : ''} ${className}`}>
      {children}
    </td>
  );
}
export function Tr({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <tr className={`group transition-colors hover:bg-[#FAF9F8] ${className}`}>{children}</tr>;
}
