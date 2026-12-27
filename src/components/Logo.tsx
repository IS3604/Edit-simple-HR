import Image from 'next/image';

/** EditSimple logo: dark text by day, light text on the night theme. */
export function Logo({ width = 66, priority = false }: { width?: number; priority?: boolean }) {
  const h = Math.round(width * 0.6);
  return (
    <>
      <Image src="/logo.png" alt="EditSimple" width={width} height={h} priority={priority} className="h-auto dark:hidden" style={{ width }} />
      <Image src="/logo-light.png" alt="EditSimple" width={width} height={h} priority={priority} className="hidden h-auto dark:block" style={{ width }} />
    </>
  );
}
