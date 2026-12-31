import { NavLink } from "react-router";

export function AdminNav() {
  const tab = ({ isActive }: { isActive: boolean }) =>
    `-mb-px border-b-2 pb-3 ${isActive ? "border-neutral-900 font-medium" : "border-transparent muted hover:text-neutral-900"}`;
  return (
    <nav aria-label="Admin" className="mb-8 flex gap-6 border-b border-neutral-200">
      <NavLink to="/admin" end className={tab}>
        Questions
      </NavLink>
      <NavLink to="/admin/upload" className={tab}>
        Upload CSV
      </NavLink>
    </nav>
  );
}
