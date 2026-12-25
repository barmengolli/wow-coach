'use client';
import { useFormStatus } from 'react-dom';
export function Search({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="button" disabled={pending}>{pending ? 'Searching Warcraft Logs' : label}</button>;
}
