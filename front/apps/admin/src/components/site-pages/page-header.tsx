/** Page title and, under it, a short line on what the page holds (QA A4: not the title again). */
export function PageHeader({ title, description }: { title: string; description: string }) {
  return (
    <header>
      <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </header>
  );
}
