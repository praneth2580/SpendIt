export default function PersonAvatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="h-11 w-11 shrink-0 rounded-full bg-brand-muted text-brand text-[17px] font-semibold uppercase flex items-center justify-center"
    >
      {[...name.trim()][0] ?? '?'}
    </span>
  );
}
