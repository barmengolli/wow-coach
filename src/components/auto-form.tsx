'use client';
// A plain GET form that submits as soon as a choice changes. Without JavaScript the button still works.
export function AutoForm({ children, className }: { children: React.ReactNode; className?: string }) {
  return (<form method="get" className={className} onChange={(e) => e.currentTarget.requestSubmit()}>{children}<noscript><button className="field">Show</button></noscript></form>);
}
