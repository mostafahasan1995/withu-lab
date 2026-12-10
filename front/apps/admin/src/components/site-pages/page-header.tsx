/** Title and the muted line under it, as in the designs (the same words twice). */
export function PageHeader({ title }: { title: string }) {
  return (
    <header>
      <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{title}</p>
    </header>
  );
}
