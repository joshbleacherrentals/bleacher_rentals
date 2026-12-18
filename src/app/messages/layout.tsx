// Each Messages page sets its own spacing: Internal fills the page edge to edge, External is padded.
export default function MessagesLayout({ children }: { children: React.ReactNode }) {
  return <div className="h-full">{children}</div>;
}
